#!/bin/bash
# ============================================================
#  Hosanna Cast - ecran de projection en plein ecran (macOS)
#  1) Remplace le lien ci-dessous par le lien /display?k=... de l'eglise
#     (console > Ecran > Copier le lien).
#  2) Une seule fois, dans Terminal :  chmod +x hosanna-ecran-mac.command
#  3) Branche le projecteur, puis double-clique ce fichier.
#  Pour fermer l'ecran : Cmd+Q
# ============================================================
URL="https://VOTRE-SITE.example/display?k=VOTRE_JETON"

# navigateur : Chrome, sinon Edge
if   [ -d "/Applications/Google Chrome.app" ];  then APP="Google Chrome"
elif [ -d "/Applications/Microsoft Edge.app" ]; then APP="Microsoft Edge"
else echo "Chrome ou Edge introuvable. Installe Google Chrome."; read -r -p "Entree pour fermer"; exit 1; fi

# position du 2e ecran (le projecteur). Les ecrans macOS ont l'origine en bas a gauche ; Chrome en haut a gauche.
POS=$(osascript -l JavaScript -e '
ObjC.import("AppKit");
var s = $.NSScreen.screens, n = s.count;
var p = s.objectAtIndex(0).frame;
var f = n > 1 ? s.objectAtIndex(1).frame : p;
var x = n > 1 ? f.origin.x : 0;
var y = n > 1 ? p.size.height - (f.origin.y + f.size.height) : 0;
Math.round(x) + "," + Math.round(y);
' 2>/dev/null)
[ -z "$POS" ] && POS="0,0"
X=${POS%,*}; Y=${POS#*,}
X=$((X + 60)); Y=$((Y + 60))      # +60 : la fenetre demarre bien a l'interieur du 2e ecran

# profil dedie : sans lui, Chrome reutilise la fenetre deja ouverte et ignore la position / le mode kiosque
PROFIL="$HOME/Library/Application Support/HosannaDisplay"
open -na "$APP" --args \
  --user-data-dir="$PROFIL" \
  --kiosk --app="$URL" \
  --window-position="$X,$Y" \
  --autoplay-policy=no-user-gesture-required \
  --no-first-run --no-default-browser-check --noerrdialogs \
  --disable-session-crashed-bubble --disable-infobars \
  --disable-features=Translate,TranslateUI \
  --overscroll-history-navigation=0
