#!/usr/bin/env python3
"""Ponte PagNow ↔ Frigate (Prevenção › Alertas de desvio).

Roda no computador da loja, ao lado do Frigate. Manda ao PagNow só os EVENTOS "pessoa na câmera"
(hora, câmera, zonas). Vídeo e foto só sobem quando o PagNow pede, isto é, quando a visita virou alerta.
Não faz reconhecimento facial nem identifica ninguém.

Sem internet, guarda tudo num arquivo e reenvia quando a internet volta (nada se perde).
Só usa a biblioteca padrão do Python.
"""
import json, os, sys, time, urllib.request, urllib.error

VERSAO = "1.0.0"
FN = os.environ.get("PAGNOW_FN", "https://gdnvjpmpfgautrmtkjmx.supabase.co/functions/v1/cameras")
FRIGATE = os.environ.get("FRIGATE_URL", "http://frigate:5000").rstrip("/")
DADOS = os.environ.get("DADOS", "/dados")
ESTADO = os.path.join(DADOS, "estado.json")
MAX_VIDEO = 45 * 1024 * 1024   # vídeo maior que isso sobe só a foto


def log(*a):
    print(time.strftime("%d/%m %H:%M:%S"), *a, flush=True)


def ler_estado():
    try:
        with open(ESTADO) as f:
            return json.load(f)
    except Exception:
        return {}


def salvar_estado(e):
    tmp = ESTADO + ".tmp"
    with open(tmp, "w") as f:
        json.dump(e, f)
    os.replace(tmp, ESTADO)
    try:
        os.chmod(ESTADO, 0o600)
    except Exception:
        pass


def http(url, metodo="GET", corpo=None, cab=None, tempo=30):
    req = urllib.request.Request(url, data=corpo, method=metodo, headers=cab or {})
    with urllib.request.urlopen(req, timeout=tempo) as r:
        return r.status, r.read()


def pagnow(acao, dados, token=None, tempo=30):
    cab = {"content-type": "application/json"}
    if token:
        cab["authorization"] = "Bearer " + token
    corpo = json.dumps({"acao": acao, **dados}).encode()
    try:
        _, r = http(FN, "POST", corpo, cab, tempo)
        return json.loads(r or b"{}")
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read() or b"{}").get("erro")
        except Exception:
            msg = None
        if e.code == 401:
            raise PermissionError(msg or "não autorizado")
        raise RuntimeError(f"PagNow {e.code}: {msg or ''}")


def frigate_json(caminho):
    _, r = http(FRIGATE + caminho, tempo=20)
    return json.loads(r)


def ativar(estado):
    codigo = os.environ.get("CODIGO", "").strip()
    if not codigo:
        log("Sem código de ativação. Gere um no Painel › Prevenção › Câmeras e rode o instalador de novo.")
        return False
    try:
        r = pagnow("ativar", {"codigo": codigo, "versao": VERSAO})
    except Exception as e:
        log("Ativação falhou:", e)
        return False
    estado["token"] = r["token"]
    estado["loja"] = r.get("loja", "")
    salvar_estado(estado)
    log("Ligado ao PagNow. Loja:", estado["loja"])
    return True


def buscar_eventos(estado):
    """Passagens de pessoa já terminadas nas últimas 3 horas que ainda não foram para a fila."""
    desde = time.time() - 3 * 3600
    evs = frigate_json(f"/api/events?labels=person&in_progress=0&after={desde:.0f}&limit=300")
    enviados = estado.setdefault("enviados", {})
    fila = estado.setdefault("fila", [])
    na_fila = {e["id"] for e in fila}
    novos = 0
    for e in evs:
        if not e.get("end_time") or e["id"] in enviados or e["id"] in na_fila:
            continue
        fila.append({
            "id": e["id"], "camera": e.get("camera"), "label": e.get("label", "person"),
            "start_time": e.get("start_time"), "end_time": e.get("end_time"),
            "zones": e.get("zones") or [], "has_clip": bool(e.get("has_clip")),
            "score": (e.get("data") or {}).get("top_score") or e.get("top_score"),
        })
        novos += 1
    return novos


def enviar_fila(estado):
    fila = estado.get("fila", [])
    enviados = estado.setdefault("enviados", {})
    while fila:
        lote = fila[:100]
        pagnow("eventos", {"eventos": lote}, estado["token"])
        for e in lote:
            enviados[e["id"]] = e["end_time"]
        del fila[:len(lote)]
        salvar_estado(estado)
    # esquece o que já saiu há mais de 6 horas (o Frigate só é consultado nas últimas 3)
    limite = time.time() - 6 * 3600
    for k in [k for k, v in enviados.items() if (v or 0) < limite]:
        del enviados[k]


def status_cameras():
    try:
        st = frigate_json("/api/stats")
    except Exception:
        return []
    out = []
    for nome, c in (st.get("cameras") or {}).items():
        fps = float(c.get("camera_fps") or 0)
        out.append({"nome": nome, "ok": fps > 0, "fps": round(fps, 1)})
    return out


def subir(token, visita, fid, tipo, conteudo):
    r = pagnow("midia_url", {"visita": visita, "frigate_id": fid, "tipo": tipo}, token)
    ct = "video/mp4" if tipo == "mp4" else "image/jpeg"
    http(r["url"], "PUT", conteudo, {"content-type": ct, "x-upsert": "true"}, tempo=300)
    return r["path"]


def baixar(caminho, limite=None):
    try:
        req = urllib.request.Request(FRIGATE + caminho)
        with urllib.request.urlopen(req, timeout=120) as r:
            dados = r.read((limite or 0) + 1) if limite else r.read()
            if limite and len(dados) > limite:
                return None
            return dados if r.status == 200 and dados else None
    except Exception:
        return None


def atender_pedidos(estado, pedidos):
    for p in pedidos or []:
        for ev in p.get("eventos", []):
            fid = ev["frigate_id"]
            foto = baixar(f"/api/events/{fid}/snapshot.jpg?bbox=1&quality=80")
            video = baixar(f"/api/events/{fid}/clip.mp4?padding=5", MAX_VIDEO)
            dados = {"visita": p["visita"], "frigate_id": fid, "sem_video": video is None}
            if foto:
                dados["foto"] = subir(estado["token"], p["visita"], fid, "jpg", foto)
            if video:
                dados["video"] = subir(estado["token"], p["visita"], fid, "mp4", video)
            pagnow("midia_ok", dados, estado["token"])
            log("Alerta", p["visita"][:8], "câmera", ev.get("camera"), "vídeo" if video else "sem vídeo", "foto" if foto else "sem foto")


def main():
    os.makedirs(DADOS, exist_ok=True)
    estado = ler_estado()
    log(f"Ponte PagNow {VERSAO} · Frigate em {FRIGATE}")
    while not estado.get("token"):
        if ativar(estado):
            break
        time.sleep(60)
    ultimo_sinal = 0
    while True:
        try:
            n = buscar_eventos(estado)
            if n:
                salvar_estado(estado)
        except Exception as e:
            log("Frigate não respondeu:", e)
        try:
            enviar_fila(estado)
            if time.time() - ultimo_sinal >= 60:
                r = pagnow("sinal", {"versao": VERSAO, "cameras": status_cameras()}, estado["token"])
                ultimo_sinal = time.time()
                atender_pedidos(estado, r.get("pedidos"))
        except PermissionError as e:
            log("O PagNow recusou este computador:", e, "· gere um código novo no Painel e rode o instalador de novo.")
            estado.pop("token", None)
            salvar_estado(estado)
            time.sleep(300)
            while not estado.get("token"):
                if ativar(estado):
                    break
                time.sleep(300)
        except Exception as e:
            log("Sem internet ou PagNow fora, tento de novo:", e, f"({len(estado.get('fila', []))} na fila)")
        time.sleep(15)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
