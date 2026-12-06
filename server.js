const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.SERVER_PORT || process.env.PORT || 25567;
const SETTINGS_FILE = path.join(__dirname, 'settings.json');

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Statische Assets (Bilder, CSS, JS aus der vh.zip) direkt ausliefern
app.use('/assets', express.static(path.join(__dirname, 'assets')));

// Standard-Einstellungen für Admin-Panel & Rebranding
const defaultSettings = {
        maintenance: false,
            autoRebrand: true, // Ersetzt automatisch "VelocityHost" durch "COREX-Hosting"
                soldOutPages: {
                            vps: false,
                                    dedicated: false,
                                            webhost: false,
                                                    discord: false
                }
};

function getSettings() {
        if (!fs.existsSync(SETTINGS_FILE)) {
                    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaultSettings, null, 2));
        }
            return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
}

function saveSettings(settings) {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

let adminLoggedIn = false;

// Admin-Routen
app.post('/corex-admin/login', (req, res) => {
        if (req.body.password === 'admin123') { // Hier dein Passwort ändern!
                adminLoggedIn = true;
                    }
                        res.redirect(req.headers.referer || '/');
});

app.get('/corex-admin/logout', (req, res) => {
        adminLoggedIn = false;
            res.redirect('/');
});

app.post('/corex-admin/update', (req, res) => {
        if (!adminLoggedIn) return res.redirect('/');
            const settings = getSettings();
                
                    settings.maintenance = req.body.maintenance === 'on';
                        settings.autoRebrand = req.body.autoRebrand === 'on';
                            
                                for (let key in settings.soldOutPages) {
                                            settings.soldOutPages[key] = req.body[`soldout_${key}`] === 'on';
                                }

                                    saveSettings(settings);
                                        res.redirect(req.headers.referer || '/');
});

// Hilfsfunktion: Liest PHP-Dateien und löst <?php include ... ?> auf
function renderPhpTemplate(filePath, pageKey, settings) {
        let content = fs.readFileSync(filePath, 'utf8');

            // 1. Alle <?php include / require '...' ?> durch den echten Datei-Inhalt ersetzen
                content = content.replace(/<\?php\s+(?:include|require|include_once|require_once)\s*\(?['"]([^'"]+)['"]\)?\s*;?\s*\?>/gi, (match, includePath) => {
                            const fullIncludePath = path.join(__dirname, includePath);
                                    if (fs.existsSync(fullIncludePath)) {
                                                    return fs.readFileSync(fullIncludePath, 'utf8');
                                    }
                                            return `<!-- Include nicht gefunden: ${includePath} -->`;
                });

                    // 2. Eventuelle restliche einfache PHP-Echo-Tags (z.B. <?= date('Y') ?>) auflösen
                        content = content.replace(/<\?(?:php\s+echo|=)\s*date\(['"]Y['"]\)\s*;?\s*\?>/gi, new Date().getFullYear().toString());

                            // 3. Automatisches Rebranding von VelocityHost zu COREX-Hosting
                                if (settings.autoRebrand) {
                                            content = content.replace(/VelocityHost\.tn/gi, 'COREX-Hosting.de');
                                                    content = content.replace(/VelocityHost/gi, 'COREX-Hosting');
                                                            content = content.replace(/velocityhost\.tn/gi, 'corex-hosting.de');
                                }

                                    // 4. Wartungsmodus-Screen (falls aktiv und Admin nicht eingeloggt)
                                        let maintenanceOverlay = '';
                                            if (settings.maintenance && !adminLoggedIn) {
                                                        maintenanceOverlay = `
                                                                <div style="position:fixed;inset:0;z-index:99999;background:rgba(11,15,25,0.97);backdrop-filter:blur(12px);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:sans-serif;text-align:center;padding:24px;">
                                                                            <div style="width:64px;height:64px;border:4px solid #06b6d4;border-top-color:transparent;border-radius:50%;animation:corexSpin 1s linear infinite;margin-bottom:24px;"></div>
                                                                                        <h1 style="font-size:2.5rem;font-weight:800;margin-bottom:12px;background:linear-gradient(to right,#06b6d4,#8b5cf6);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">Wartungsarbeiten</h1>
                                                                                                    <p style="color:#9ca3af;max-width:460px;line-height:1.6;">Wir optimieren aktuell unsere Server-Infrastruktur. COREX-Hosting ist in Kürze wieder für Sie erreichbar!</p>
                                                                                                                <style>@keyframes corexSpin { to { transform: rotate(360deg); } }</style>
                                                                                                                        </div>`;
                                            }

                                                // 5. Ausverkauft-Banner für gesperrte Kategorien (z.B. vps.php, dedicated.php)
                                                    let soldOutScript = '';
                                                        if (settings.soldOutPages[pageKey]) {
                                                                    soldOutScript = `
                                                                            <script>
                                                                                        document.addEventListener("DOMContentLoaded", () => {
                                                                                                            document.querySelectorAll('a, button').forEach(el => {
                                                                                                                                    if (/order|buy|get started|bestellen|mieten/i.test(el.innerText)) {
                                                                                                                                                                el.innerText = "Ausverkauft";
                                                                                                                                                                                        el.style.background = "#374151";
                                                                                                                                                                                                                el.style.color = "#ef4444";
                                                                                                                                                                                                                                        el.style.pointerEvents = "none";
                                                                                                                                                                                                                                                                el.style.opacity = "0.7";
                                                                                                                                    }
                                                                                                            });
                                                                                        });
                                                                                                </script>`;
                                                        }

                                                            // 6. Schwebendes COREX Admin-Panel unten rechts injizieren
                                                                const adminWidget = `
                                                                    <div style="position:fixed;bottom:20px;right:20px;z-index:100000;font-family:sans-serif;">
                                                                            <details style="position:relative;">
                                                                                        <summary style="list-style:none;width:48px;height:48px;border-radius:50%;background:#131b2e;border:1px solid #374151;color:#06b6d4;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 10px 25px rgba(0,0,0,0.5);font-size:20px;">⚙️</summary>
                                                                                                    <div style="position:absolute;bottom:60px;right:0;width:300px;background:#131b2e;border:1px solid #374151;border-radius:16px;padding:18px;color:#f3f4f6;box-shadow:0 20px 40px rgba(0,0,0,0.6);font-size:13px;">
                                                                                                                    ${!adminLoggedIn ? `
                                                                                                                                        <div style="font-weight:700;color:#06b6d4;margin-bottom:10px;">COREX Admin Login</div>
                                                                                                                                                            <form action="/corex-admin/login" method="POST">
                                                                                                                                                                                    <input type="password" name="password" placeholder="Passwort (admin123)" style="width:100%;padding:8px;border-radius:8px;background:#0b0f19;border:1px solid #374151;color:#fff;margin-bottom:10px;box-sizing:border-box;">
                                                                                                                                                                                                            <button type="submit" style="width:100%;padding:8px;border-radius:8px;background:linear-gradient(to right,#06b6d4,#8b5cf6);border:none;color:#fff;font-weight:600;cursor:pointer;">Einloggen</button>
                                                                                                                                                                                                                                </form>
                                                                                                                                                                                                                                                ` : `
                                                                                                                                                                                                                                                                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                                                                                                                                                                                                                                                                                            <strong style="color:#06b6d4;">COREX Control</strong>
                                                                                                                                                                                                                                                                                                                    <a href="/corex-admin/logout" style="color:#f87171;text-decoration:none;font-size:12px;">Logout</a>
                                                                                                                                                                                                                                                                                                                                        </div>
                                                                                                                                                                                                                                                                                                                                                            <form action="/corex-admin/update" method="POST">
                                                                                                                                                                                                                                                                                                                                                                                    <label style="display:flex;justify-content:space-between;margin-bottom:8px;cursor:pointer;">
                                                                                                                                                                                                                                                                                                                                                                                                                <span>Wartungsmodus</span>
                                                                                                                                                                                                                                                                                                                                                                                                                                            <input type="checkbox" name="maintenance" ${settings.maintenance ? 'checked' : ''}>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                    </label>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            <label style="display:flex;justify-content:space-between;margin-bottom:12px;cursor:pointer;">
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        <span>Auto-Branding (COREX)</span>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    <input type="checkbox" name="autoRebrand" ${settings.autoRebrand ? 'checked' : ''}>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            </label>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    <div style="border-top:1px solid #1f2937;padding-top:8px;margin-bottom:12px;">
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                <div style="color:#9ca3af;font-size:11px;margin-bottom:6px;font-weight:600;">KATEGORIE AUSVERKAUFT:</div>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            ${Object.keys(settings.soldOutPages).map(k => `
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            <label style="display:flex;justify-content:space-between;margin-bottom:4px;cursor:pointer;text-transform:uppercase;font-size:12px;">
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                <span>${k}.php</span>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    <input type="checkbox" name="soldout_${k}" ${settings.soldOutPages[k] ? 'checked' : ''}>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    </label>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                `).join('')}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        </div>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                <button type="submit" style="width:100%;padding:8px;border-radius:8px;background:linear-gradient(to right,#06b6d4,#8b5cf6);border:none;color:#fff;font-weight:600;cursor:pointer;">Speichern</button>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    </form>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    `}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                </div>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        </details>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            </div>`;

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                return content.replace(/<\/body>/i, `${maintenanceOverlay}${soldOutScript}${adminWidget}</body>`);
}

// Dynamisches Routing für alle .php-Dateien (z.B. /, /index.php, /vps.php oder /vps)
app.get('*', (req, res) => {
        const settings = getSettings();
            let reqPath = req.path === '/' ? 'index.php' : req.path.replace(/^\/+/, '');
                
                    if (!reqPath.endsWith('.php')) {
                                reqPath += '.php';
                    }

                        const safeFileName = path.basename(reqPath);
                            const targetFile = path.join(__dirname, safeFileName);
                                const pageKey = safeFileName.replace('.php', '').toLowerCase();

                                    if (fs.existsSync(targetFile)) {
                                                const html = renderPhpTemplate(targetFile, pageKey, settings);
                                                        res.send(html);
                                    } else {
                                                res.status(404).send('<h1 style="background:#0b0f19;color:#fff;height:100vh;margin:0;display:flex;align-items:center;justify-content:center;font-family:sans-serif;">404 - Seite nicht gefunden</h1>');
                                    }
});

app.listen(PORT, () => {
        console.log(`COREX-Hosting (Velocity-Template) läuft auf Port ${PORT}`);
});