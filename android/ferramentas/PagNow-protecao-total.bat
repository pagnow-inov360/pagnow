@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title PagNow - protecao total do tablet
echo.
echo  PagNow - PROTECAO TOTAL do tablet (o PagNow vira o dono do tablet)
echo  -------------------------------------------------------------------
echo  Nao apaga nada do tablet. Antes de continuar, no tablet:
echo   1. Ajustes ^> Contas (ou Senhas e contas): remova TODAS as contas (Google e outras).
echo   2. Ajustes ^> Sobre o tablet: toque 7 vezes em "Numero da versao".
echo   3. Ajustes ^> Sistema ^> Opcoes do desenvolvedor: ligue "Depuracao USB".
echo   4. Ligue o tablet neste computador pelo cabo USB e toque em "Permitir" no tablet
echo      (marque "Sempre permitir deste computador").
echo.
pause
set PT=%~dp0platform-tools
set ADB="%PT%\adb.exe"
if not exist %ADB% (
  echo Baixando as ferramentas oficiais do Android ^(Google^)...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri https://dl.google.com/android/repository/platform-tools-latest-windows.zip -OutFile '%~dp0pt.zip'; Expand-Archive -Force '%~dp0pt.zip' '%~dp0'"
  del "%~dp0pt.zip" 2>nul
)
if not exist %ADB% (
  echo [ERRO] Nao consegui baixar as ferramentas. Confira a internet do computador e rode de novo.
  goto fim
)
%ADB% start-server >nul 2>&1
echo.
echo Procurando o tablet (se ficar parado aqui, confira o cabo e o "Permitir" na tela do tablet)...
%ADB% wait-for-device
%ADB% devices | findstr /c:"unauthorized" >nul && (
  echo [ERRO] O tablet nao autorizou este computador. Toque em "Permitir" na tela do tablet e rode de novo.
  goto fim
)

echo.
echo [1/5] O tablet aceita a protecao total?
%ADB% shell pm list features | findstr /c:"android.software.device_admin" >nul
if errorlevel 1 (
  echo [NAO ACEITA] O fabricante tirou este recurso do Android deste tablet.
  echo Use a protecao basica: no PagNow, area do responsavel ^> Preparar este tablet.
  goto fim
)
echo OK.

echo [2/5] O PagNow ja e o dono do tablet?
%ADB% shell dpm list-owners | findstr /c:"br.com.beep.caixa" >nul
if not errorlevel 1 (
  echo Ja esta na protecao total. Nada a fazer.
  goto abrir
)
%ADB% shell dpm list-owners | findstr /i /c:"Device Owner" >nul
if not errorlevel 1 (
  echo [ERRO] Outro app ja e o dono deste tablet:
  %ADB% shell dpm list-owners
  echo So zerando o tablet ^(restaurar dados de fabrica^) para trocar.
  goto fim
)
echo Ainda nao.

echo [3/5] PagNow instalado?
%ADB% shell pm path br.com.beep.caixa | findstr /c:"package:" >nul
if errorlevel 1 (
  echo Nao esta. Baixando a versao oficial e instalando...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri https://github.com/pagnow-inov360/pagnow/releases/download/android-teste/pagnow.apk -OutFile '%~dp0pagnow.apk'"
  %ADB% install -r "%~dp0pagnow.apk"
  %ADB% shell pm path br.com.beep.caixa | findstr /c:"package:" >nul
  if errorlevel 1 (
    echo [ERRO] Nao consegui instalar o PagNow. Instale pelo QR do APK e rode de novo.
    goto fim
  )
)
echo OK.

echo [4/5] Contas e usuarios no tablet...
%ADB% shell dumpsys account | findstr /c:"Account {" >nul
if not errorlevel 1 (
  echo [FALTA] Ainda ha conta no tablet:
  %ADB% shell dumpsys account | findstr /c:"Account {"
  echo Remova em Ajustes ^> Contas e rode de novo.
  goto fim
)
set USUARIOS=0
%ADB% shell pm list users > "%TEMP%\pagnow_usuarios.txt"
for /f %%u in ('find /c "UserInfo{" ^< "%TEMP%\pagnow_usuarios.txt"') do set USUARIOS=%%u
if !USUARIOS! GTR 1 (
  echo [FALTA] O tablet tem mais de um usuario ^(ou "Espaco infantil"^):
  %ADB% shell pm list users
  echo Apague os outros em Ajustes ^> Usuarios e rode de novo.
  goto fim
)
echo OK.

echo [5/5] Deixando o PagNow como dono do tablet...
%ADB% shell dpm set-device-owner br.com.beep.caixa/.AdminQuiosque
%ADB% shell dpm list-owners | findstr /c:"br.com.beep.caixa" >nul
if errorlevel 1 (
  echo.
  echo [NAO DEU] O Android recusou ^(mensagem acima^). Mande uma foto desta tela para o suporte.
  echo  - "already some accounts": ainda tem conta. Remova e rode de novo.
  echo  - "already several users": apague os outros usuarios e rode de novo.
  echo  - "already provisioned" ou "not allowed": este tablet so aceita zerado. Use o QR de preparo.
  goto fim
)
echo.
echo ========================================================
echo  PRONTO: protecao total ligada.
echo ========================================================

:abrir
%ADB% shell am start -n br.com.beep.caixa/.MainActivity >nul 2>&1
echo.
echo No tablet: area do responsavel ^> ligue o quiosque e confira "Preparar este tablet"
echo (deve mostrar "Protecao total: Ligada"). Depois pode desligar a "Depuracao USB".

:fim
%ADB% kill-server >nul 2>&1
echo.
pause
