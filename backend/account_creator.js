import puppeteer from 'puppeteer';
import fs from 'fs';
import readline from 'readline';
import { GologinApi } from 'gologin';

const PROFILES_DIR = './profiles';
if (!fs.existsSync(PROFILES_DIR)) fs.mkdirSync(PROFILES_DIR);

function askQuestion(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(query, ans => { rl.close(); resolve(ans); }));
}

function randomLogin() {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const lettersAndDigits = 'abcdefghijklmnopqrstuvwxyz1234567890';
  let name = letters[Math.floor(Math.random() * letters.length)];
  for (let i = 0; i < 7; i++) {
    name += lettersAndDigits[Math.floor(Math.random() * lettersAndDigits.length)];
  }
  return name;
}

function randomPassword() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890-+*=_!@#$%^&(){}[]|:;,.<>?/`~';
  let pass = '';
  for (let i = 0; i < 12; i++) pass += chars[Math.floor(Math.random() * chars.length)];
  return pass;
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  const gologinToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2ODcwMDczZWVjOTQyZWYzMTYxYzY5NTIiLCJ0eXBlIjoiZGV2Iiwiand0aWQiOiI2OGE2NjU4YTA0YTI4OTA3OWRhY2MwNzMifQ.ef9XKK6u1i40tYiSXNm8EargFSVt99pwkgJw8Lm6OAk";
  const login = randomLogin();
  const password = randomPassword();
  const gologin = GologinApi({ token: gologinToken });

  let profile;

  try {
    profile = await gologin.createProfileRandomFingerprint('Temp Profile');
    const profileId = profile.id;

    const { browser } = await gologin.launch({ profileId });
    const page = await browser.newPage();

    // --- Rejestracja na int.pl ---
    await page.goto('https://int.pl', { waitUntil: 'networkidle2' });
    await page.waitForSelector('button[ui-sref="main.register"]', { visible: true });
    await page.click('button[ui-sref="main.register"]');
    await delay(1500);

    await page.waitForSelector('#loginId', { visible: true });
    await page.type('#loginId', login, { delay: 100 });

    const passwordFields = await page.$$('input[type="password"]');
    if (passwordFields.length >= 2) {
      await passwordFields[0].type(password, { delay: 100 });
      await passwordFields[1].type(password, { delay: 100 });
    } else throw new Error('Nie znaleziono pól hasła na int.pl');

    const checkbox = await page.$('#portalRulesId');
    if (checkbox) await checkbox.click();
    await delay(500);

    console.log('🛑 Rozwiąż captcha ręcznie, potem naciśnij Enter...');
    await askQuestion('Enter po CAPTCHA...');

    await page.waitForSelector('button[data-track-click="regClickCreate"]', { visible: true });
    await page.click('button[data-track-click="regClickCreate"]');
    await delay(3000);

    const cookies = await page.cookies();
    fs.writeFileSync(`${PROFILES_DIR}/int_${Date.now()}.json`, JSON.stringify({ login, password, cookies, timestamp: new Date().toISOString() }, null, 2));
    console.log('✅ Formularz int.pl wysłany, cookies zapisane');

    // --- Rejestracja na Reddit ---
    await page.goto('https://www.reddit.com/login/', { waitUntil: 'networkidle2' });
    await page.waitForSelector('auth-flow-link[step="register"]', { visible: true });
    await page.click('auth-flow-link[step="register"]');
    await delay(1000);

    const redditEmail = `${login}@int.pl`;
    const shadowHostCode = await page.waitForSelector('faceplate-text-input#register-email', { visible: true });

    if (shadowHostCode) {
      await page.evaluate((host, email) => {
        const input = host.shadowRoot.querySelector('input[name="email"]');
        if (input) {
          input.focus();
          input.value = email;
          input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
          input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        }
      }, shadowHostCode, redditEmail);

      console.log('🟢 Rozwiąż captcha Reddit i naciśnij Enter...');
      await askQuestion('Enter po CAPTCHA...');
    }

    // --- Logowanie na int.pl w nowej karcie ---
    const newPage = await browser.newPage();
    await newPage.goto('https://int.pl', { waitUntil: 'networkidle2' });
    await newPage.type('#emailId', redditEmail, { delay: 100 });
    await newPage.type('#passwordId', password, { delay: 100 });
    await newPage.click('button.button.button--left.button--smaller.button--mark.button--moema[type="submit"]');
    await delay(2000);

    // --- Przejście do poczty i spam ---
    await newPage.waitForSelector('button.button[ng-click="success();"]', { visible: true });
    await newPage.click('button.button[ng-click="success();"]');
    await delay(10000);

    await newPage.evaluate(() => {
      const folders = Array.from(document.querySelectorAll('span.navigation-item__name'));
      const spam = folders.find(f => f.textContent.trim() === 'Spam');
      if (spam) spam.click();
    });
    await delay(5000);

    const messageFound = await newPage.evaluate(() => {
      const msg = Array.from(document.querySelectorAll('div.msglist-item__link')).find(m => {
        const from = m.querySelector('span[ng-bind]');
        const subject = m.querySelector('div.msglist-item__message__subject span');
        return from && subject && from.textContent.includes('Reddit') &&
               subject.textContent.includes('is your Reddit verification code');
      });
      if (msg) msg.click();
      return !!msg;
    });

    if (!messageFound) throw new Error('Nie znaleziono wiadomości od Reddita w Spam');
    await delay(3000);

    const code = await newPage.evaluate(() => {
      const subjectEl = document.querySelector('div.msglist-item__message__subject span');
      if (!subjectEl) return null;
      const match = subjectEl.textContent.match(/\d{6}/);
      return match ? match[0] : null;
    });

    if (!code) throw new Error('Nie udało się odczytać kodu weryfikacyjnego');
    console.log(`✅ Kod weryfikacyjny z maila Reddit: ${code}`);

    // --- Wpisanie kodu na Reddit w Shadow DOM ---
    // Przekazujemy kod z maila w zmiennej `code`
// Zakładamy, że zmienna `code` zawiera kod weryfikacyjny
await page.bringToFront();

// --- Czekamy aż ręcznie wpiszesz kod weryfikacyjny ---
console.log('🛑 Wpisz ręcznie kod weryfikacyjny na Reddit, a następnie naciśnij Enter w terminalu...');
await askQuestion('Enter po wpisaniu kodu...');

// --- Wpisanie hasła do Shadow DOM ---
const shadowHost = await page.waitForSelector('faceplate-text-input#register-password', { visible: true });

await page.evaluate((host, password) => {
  const shadowRoot = host.shadowRoot;
  if (!shadowRoot) return;

  const labelContainer = shadowRoot.querySelector('div.label-container.interior-label');
  if (labelContainer) labelContainer.click();

  const boundarySpan = shadowRoot.querySelector('span.input-boundary-box');
  if (boundarySpan) boundarySpan.click();

  const input = shadowRoot.querySelector('input[name="password"]');
  if (input) {
    input.focus();
    input.value = password;
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }
}, shadowHost, password);

console.log('✅ Hasło wpisane automatycznie.');

// --- Czekamy aż użytkownik kliknie "Kontynuuj" na stronie Reddit ---
// --- Czekamy aż użytkownik kliknie "Kontynuuj" na stronie Reddit ---
console.log('🛑 Kliknij "Kontynuuj" na stronie Reddit, a następnie naciśnij Enter w terminalu...');
await askQuestion('Enter po kliknięciu "Kontynuuj"...');

// --- Automatyczne kliknięcie przycisku "Mężczyzna" w Shadow DOM ---
try {
  const shadowHostHandle = await page.waitForSelector('shreddit-slotter', { visible: true });
  const shadowRootHandle = await shadowHostHandle.evaluateHandle(el => el.shadowRoot);

  const maleButtonHandle = await shadowRootHandle.evaluateHandle(root => 
    root.querySelector('button[name="genderEnum"][value="MALE"]')
  );

  await maleButtonHandle.click();
  console.log('✅ Kliknięto przycisk "Mężczyzna"');
} catch (err) {
  console.error('❌ Nie udało się kliknąć przycisku "Mężczyzna":', err);
}
// --- Odczekanie 15 sekund ---
console.log('⏱ Czekam 15 sekund przed kliknięciem przycisku...');
await delay(15000);

// --- Kliknięcie pierwszego dostępnego przycisku w Shadow DOM ---
try {
  const shadowHostHandle = await page.waitForSelector('shreddit-slotter', { visible: true });
  const shadowRootHandle = await shadowHostHandle.evaluateHandle(el => el.shadowRoot);

  // Pobieramy wszystkie przyciski typu checkbox w Shadow DOM
  const buttons = await shadowRootHandle.evaluateHandle(root => Array.from(root.querySelectorAll('button[role="checkbox"]')));

  // Klikamy pierwszy przycisk z listy (można dodać logikę losowania jeśli chcesz)
  const firstButton = await buttons.evaluateHandle(btns => btns[0]);
  await firstButton.click();

  console.log('✅ Kliknięto przycisk w Shadow DOM.');
} catch (err) {
  console.error('❌ Nie udało się kliknąć przycisku w Shadow DOM:', err);
}
console.log('🛑 Kliknij "Kontynuuj" na stronie Reddit, a następnie naciśnij Enter w terminalu...');
await askQuestion('Enter po kliknięciu "Kontynuuj"...');

// --- Zapis cookies po zalogowaniu ---
const redditCookies = await page.cookies();
fs.writeFileSync(`${PROFILES_DIR}/reddit_${Date.now()}.json`, JSON.stringify({
  login: redditEmail,
  password,
  cookies: redditCookies,
  timestamp: new Date().toISOString()
}, null, 2));

console.log('✅ Cookies Reddit zapisane do pliku.');
console.log('🔵 Skrypt zatrzymany, przeglądarka pozostaje otwarta. Możesz teraz korzystać ze strony ręcznie i zamknąć ją samodzielnie.');
try {
  const redditCookies = await page.cookies();
  const redditData = {
    login: redditEmail,
    password: password,
    cookies: redditCookies,
    timestamp: new Date().toISOString()
  };
  
  const filePath = `${PROFILES_DIR}/reddit_${Date.now()}.json`;
  fs.writeFileSync(filePath, JSON.stringify(redditData, null, 2));

  console.log(`✅ Cookies i dane konta Reddit zapisane do pliku: ${filePath}`);
} catch (err) {
  console.error('❌ Błąd przy zapisywaniu cookies Reddita:', err);
}

    await browser.close();
  } catch (err) {
    console.error('❌ Błąd w trakcie działania:', err);
  } finally {
    if (profile?.id) {
      await gologin.deleteProfile(profile.id);
      console.log('🟢 Tymczasowy profil GoLogin został usunięty');
    }
    await gologin.stop();
  }
}

main().catch(console.error);
