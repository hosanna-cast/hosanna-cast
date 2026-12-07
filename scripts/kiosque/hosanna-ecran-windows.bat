@echo off
rem Hosanna Cast - ecran de projection en plein ecran (Windows)
rem Premier lancement : colle le lien de l'ecran de ton eglise (console > Ecran > copier le lien). Il est retenu ensuite.
rem Pour fermer l'ecran : Alt+F4
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0hosanna-ecran.ps1" %*
