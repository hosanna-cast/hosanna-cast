@echo off
rem ============================================================
rem  Hosanna Cast - ecran de projection en plein ecran (Windows)
rem  1) Remplace le lien ci-dessous par le lien /display?k=... de l'eglise
rem     (console > Ecran > Copier le lien).
rem  2) Branche le projecteur, puis double-clique ce fichier.
rem  Pour fermer l'ecran : Alt+F4
rem ============================================================
set "URL=https://VOTRE-SITE.example/display?k=VOTRE_JETON"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0hosanna-ecran.ps1" -Url "%URL%"
