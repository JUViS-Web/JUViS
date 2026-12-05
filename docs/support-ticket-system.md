# JUVIS Support-Ticketsystem

## Überblick

Das Ticketsystem ist unabhängig von der normalen JUVIS-Anmeldung. Die öffentliche Seite ist unter `/support/` erreichbar und verwendet ausschließlich den öffentlichen Supabase-Schlüssel. Der Service-Role-Schlüssel bleibt ausschließlich serverseitig in Supabase.

## Speicherorte

- Öffentliche Oberfläche: `support/index.html`
- Öffentliche Styles: `support.css`
- Öffentliche Formularlogik: `support-public.js`
- Admin-Oberfläche: `support-admin-ui.js`
- Admin-Styles: `support-admin.css`
- Integration in die Haupt-App: `index.html` und `app.js`
- Edge Functions: `supabase/functions/<function-name>/index.ts`
- Datenbankmigrationen: `supabase/migrations/`
- Live-Datenbank: Supabase-Projekt `qtoggqoxggzcxvkocoap`, privates Schema `support_private`

## Datenbank

### `support_private.support_tickets`
Speichert Ticketkennung als SHA-256-Hash, Kategorie, Betreff, Beschreibung, Antragstellername, optionalen Kontakt, zugeordnetes Mitglied (ID plus Namenssnapshot), verknüpftes Benutzerkonto, Status, Zuständigkeit und Zeitstempel.

### `support_private.support_messages`
Speichert öffentliche Antworten und interne Notizen. Interne Notizen werden bei der öffentlichen Statusabfrage ausgeschlossen.

### `support_private.support_history`
Protokolliert Erstellung, Statusänderungen, Antworten und interne Notizen.

### `support_private.support_rate_limits`
Speichert ausschließlich einen Hash der IP-Adresse sowie Zähler und Zeitfenster. Roh-IP-Adressen werden nicht in dieser Tabelle abgelegt.

Das Schema ist nicht für PostgREST-Clients freigegeben. Tabellen haben RLS aktiviert; direkte Rechte sind auf `service_role` beschränkt.

## Edge Functions

| Funktion | JWT | Zweck |
|---|---:|---|
| `support-create-ticket` | Nein | Öffentliche Ticketerstellung; serverseitige Validierung, Ticketnummer und Rate-Limit |
| `support-check-ticket` | Nein | Öffentliche Statusabfrage anhand der Ticketnummer |
| `support-admin` | Ja | Admin-Liste, Details, Statusänderung, Zuweisung und Antworten |

Die Admin-RPCs prüfen zusätzlich serverseitig, ob das angemeldete Profil die Rolle `admin` besitzt. Die öffentliche Ticketnummer ist ein Geheimnis und muss wie ein Zugangsschlüssel behandelt werden.

## Antragsteller und Push-Mitteilungen\n\n- Der Antragstellername ist bei jeder neuen Anfrage verpflichtend.\n- Bei angemeldeten Konten wird die Mitglieder-Auswahl serverseitig begrenzt: Mitglieder sehen nur das eigene verknüpfte Mitglied; Administratoren und Jugendfeuerwehr-Leitung dürfen ein aktives Mitglied auswählen.\n- Die öffentliche Supportseite bleibt ohne Anmeldung nutzbar. Ohne gültige Sitzung wird der Mitgliedsname manuell erfasst; dabei ist keine sichere Kontoverknüpfung möglich und es kann keine Push-Mitteilung an ein Mitgliedskonto garantiert werden.\n- Bei Status-/Ticketänderungen und jeder gespeicherten Supportantwort (auch internen Notizen) wird eine allgemeine Push-Mitteilung an das verknüpfte Mitgliedskonto ausgelöst. Interne Notizinhalte werden niemals in der Push-Mitteilung angezeigt.\n- Push wird über `juvis-send-push` und die vorhandenen aktiven Geräte-Abonnements versendet. Es werden keine Ticketbeschreibung oder Antworttexte im Sperrbildschirm angezeigt.\n- Voraussetzung für den Empfang: Das Mitgliedskonto muss mit dem Mitgliedsdatensatz verknüpft sein und mindestens ein Gerät muss Push-Mitteilungen aktiviert haben.\n\n## Archiv geschlossener Tickets

Tickets mit dem Status `geschlossen` werden aus der normalen Ticketliste ausgeblendet. In der Supportverwaltung können sie über **Archiv geschlossener Tickets** weiterhin eingesehen werden. Wird ein archiviertes Ticket wieder geöffnet, erscheint es nach dem Statuswechsel erneut in der aktiven Ticketliste.

## Ticketnummern und Status

Format: `JUV-TKT-` plus 12 Zeichen aus einem Verwechslungen vermeidenden Alphabet. In der Datenbank wird nur der SHA-256-Hash gespeichert.

Statuswerte:
- `eingegangen`
- `offen`
- `in_bearbeitung`
- `rueckfrage`
- `geloest`
- `geschlossen`

## Schutzmaßnahmen

- Öffentliche Ticketerstellung: maximal 5 Anfragen je gehashter IP-Adresse innerhalb eines Stundenfensters.
- Honeypot-Feld gegen einfache automatisierte Formularübermittlungen.
- Serverseitige Eingabevalidierung.
- Interne Notizen werden nicht an Ticketinhaber ausgegeben.
- CORS ist auf `https://juvis-web.github.io` beschränkt.
- Keine Service-Role-Zugangsdaten im Browsercode.

Das Rate-Limit ist eine Basisschutzmaßnahme und kein Ersatz für einen vorgeschalteten CAPTCHA-/Bot-Schutz bei starkem Spam-Aufkommen.

## Betrieb und Prüfung

Die Edge Functions und SQL-Migrationen liegen zusätzlich im GitHub-Repository als Quellcode. Die produktive Datenbankstruktur und die aktiven Funktionsversionen werden in Supabase betrieben.

Vor einer öffentlichen Produktivfreigabe sind die tatsächlichen Browserabläufe (Ticket erstellen, Nummer kopieren, Status abrufen, Adminantwort, interne Notiz, Statuswechsel) mit einem echten Testticket durchzugehen. Ein HTTP-End-to-End-Test aus dieser Arbeitsumgebung war nicht verfügbar; Datenbank-RPC und Rate-Limit wurden separat geprüft.
