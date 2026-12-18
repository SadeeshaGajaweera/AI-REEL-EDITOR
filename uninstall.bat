@echo off
title Uninstall CLIPZO
echo Uninstalling CLIPZO...
taskkill /F /IM pythonw.exe /T >nul 2>&1

del /F /Q "%USERPROFILE%\Desktop\CLIPZO.lnk" >nul 2>&1
del /F /Q "%USERPROFILE%\Desktop\KinetixCut.lnk" >nul 2>&1
del /F /Q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\CLIPZO.lnk" >nul 2>&1
del /F /Q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\KinetixCut.lnk" >nul 2>&1
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\CLIPZO" /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\KinetixCut" /f >nul 2>&1

echo CLIPZO shortcuts and registry entries removed.
echo Removing application folder...
cd /d "%TEMP%"
rmdir /S /Q "%LOCALAPPDATA%\Programs\CLIPZO" >nul 2>&1
rmdir /S /Q "%LOCALAPPDATA%\Programs\KinetixCut" >nul 2>&1
echo CLIPZO uninstalled successfully.
pause
