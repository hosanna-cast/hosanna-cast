#!/bin/bash
# Hosanna Cast - changer le lien de l'ecran (autre eglise, nouveau lien apres rotation du jeton...)
rm -f "$HOME/Library/Application Support/HosannaEcran/lien.txt"
exec "$(cd "$(dirname "$0")" && pwd)/hosanna-ecran-mac.command"
