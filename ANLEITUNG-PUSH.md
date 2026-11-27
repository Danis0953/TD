# TD by Danis – Push einrichten (einmalig)

Projekt auf Netlify: td-by-danis (https://app.netlify.com/projects/td-by-danis)

1. Deploy (im entpackten Ordner, Node.js nötig):
   npm install
   npx netlify-cli deploy --prod --site 6d7e5ceb-8bad-4f03-b186-11c5db77cceb
   (oder Ordner in ein GitHub-Repo legen und in Netlify mit dem Projekt verbinden)

2. Netlify → Project configuration → Environment variables (Scope: Functions):
   VAPID_PUBLIC_KEY   = (aus VAPID-Schluessel.txt)
   VAPID_PRIVATE_KEY  = (aus VAPID-Schluessel.txt, als Secret)
   VAPID_SUBJECT      = mailto:deine@mail.de
   GIST_TOKEN         = dein GitHub-Token (Berechtigung "gist") – derselbe wie in der App

3. Neu deployen (Variablen gelten erst nach einem Deploy).

4. In der App: ⚙ → GitHub-Token eintragen → „Push-Erinnerungen aktivieren“ (auf jedem Gerät).
   iPhone: App zuerst über „Zum Home-Bildschirm“ installieren.

Die Funktion „push“ läuft jede Minute und sendet fällige Erinnerungen an alle aktivierten Geräte.
