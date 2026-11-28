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

---

## Konten (Anmeldung mit Name + Passwort)

Jede Person kann in der App ein eigenes Konto anlegen (Einstellungen → „Anmelden / Konto erstellen“). Auf jedem Gerät mit demselben Namen und Passwort sind dieselben Daten da, ein anderes Konto sieht nichts davon.

**Konten laufen nur auf der Netlify-Installation** (die Funktion `/api` speichert die Daten). Mit der reinen GitHub-Pages-Seite im Feld „Server“ die Netlify-Adresse eintragen, z. B. `https://td-by-danis.netlify.app`.

Netlify-Umgebungsvariablen (zusätzlich zu den Push-Schlüsseln):
- `REGISTER_CODE` (optional): Wenn gesetzt, braucht man beim Erstellen eines Kontos diesen Einladungscode. Empfohlen, damit nicht jeder ein Konto anlegen kann.

Hinweise:
- Passwörter der Konten werden auf dem Server nur als scrypt-Hash gespeichert, nach 5 Fehlversuchen gibt es 5 Minuten Sperre.
- Aufgaben und Termine liegen auf dem Server unverschlüsselt. Der Passwort-Tresor bleibt mit der PIN verschlüsselt, der Server sieht nur den verschlüsselten Block.
- Ohne Konto funktioniert weiterhin der Gast-Modus mit GitHub-Token.
