# Hosanna Cast - ouvre l'ecran de projection en plein ecran (mode kiosque) sur le 2e ecran (le projecteur).
param([string]$Url = "", [switch]$Reset)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic

# 0) lien de l'ecran DE CETTE EGLISE : demande une seule fois, puis retenu sur cet ordinateur (-Reset pour le changer)
$cfgDir = Join-Path $env:APPDATA "HosannaEcran"
$cfg = Join-Path $cfgDir "lien.txt"
if ($Url -eq "" -and -not $Reset -and (Test-Path $cfg)) { $Url = (Get-Content $cfg -Raw).Trim() }
while ($Url -notmatch '^https?://.+/display\?') {
  $Url = ([Microsoft.VisualBasic.Interaction]::InputBox("Colle ici le lien de l'ecran de ton eglise (console > Ecran > copier le lien).`n`nIl ressemble a : https://.../display?k=...", "Hosanna Ecran", "")).Trim()
  if ($Url -eq "") { exit }
}
New-Item -ItemType Directory -Force $cfgDir | Out-Null
Set-Content -Path $cfg -Value $Url -NoNewline

# 1) navigateur : Chrome, sinon Edge (memes options)
$candidats = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
$nav = $candidats | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $nav) { Write-Host "Chrome ou Edge introuvable. Installe Google Chrome."; Read-Host "Entree pour fermer"; exit 1 }

# 2) ecran cible : le premier ecran NON principal (le projecteur), sinon l'ecran principal
$ecrans = [System.Windows.Forms.Screen]::AllScreens
$cible = $ecrans | Where-Object { -not $_.Primary } | Select-Object -First 1
if (-not $cible) { $cible = $ecrans | Select-Object -First 1; Write-Host "Un seul ecran detecte : ouverture sur l'ecran principal." }
# +60 px : la fenetre demarre bien a l'interieur de l'ecran cible, quel que soit le zoom Windows
$x = $cible.Bounds.X + 60
$y = $cible.Bounds.Y + 60

# 3) profil dedie : sans lui, Chrome reutilise la fenetre deja ouverte et ignore la position / le mode kiosque
$profil = Join-Path $env:LOCALAPPDATA "HosannaDisplay"
$opts = @(
  "--user-data-dir=`"$profil`"",
  "--kiosk", "--app=`"$Url`"",
  "--window-position=$x,$y",
  "--autoplay-policy=no-user-gesture-required",   # videos avec son sans clic
  "--no-first-run", "--no-default-browser-check", "--noerrdialogs",
  "--disable-session-crashed-bubble", "--disable-infobars",
  "--disable-features=Translate,TranslateUI",
  "--overscroll-history-navigation=0"
)
Start-Process -FilePath $nav -ArgumentList $opts
