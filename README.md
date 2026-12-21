# Sveća

Tajmer za učenje u obliku sveće koja gori dok učiš. Ritam (npr. 25 min učenje / 5 min odmor) ili štoperica, zvuci za fokus i sati učenja po danima i predmetima.

*A Windows study timer shaped as a burning candle: pomodoro-style rhythm or stopwatch, focus sounds, study hours per day and subject. UI in Serbian.*

![Sveća, tajmer](slike/sveca.png)

## Šta zna

- **Ritam ili štoperica**, sa prekidačem. Odmor počinje sam, a učenje čeka tvoj klik.
- **Predmet i ciljevi** za svaki krug („Zadaci 1–10 iz zbirke"), koje štikliraš.
- **Mali prozor** koji stoji iznad svih drugih, da vidiš vreme dok deliš ekran ili rešavaš.
- **Zvuci**: kiša, vatra, kafić, beli šum i zvono na kraju kruga.
- **Muzika**: prikazuje šta svira na Spotifyju i ima dugmad za upravljanje (bez logovanja).
- **Prečice** koje rade i kad je prozor u pozadini: Ctrl+Alt+P (pauza), Ctrl+Alt+O (odmor), Ctrl+Alt+U (učenje).
- **Sati**: koliko si učio po danima i predmetima, dnevni cilj i niz dana zaredom.
- **Veza sa [Rokovnikom](../../../rokovnik)**: pokaže za koliko dana ti je sledeći ispit iz predmeta koji učiš.
- Ako laptop zaspi, to se ne broji kao učenje.
- Sve se čuva u `Dokumenti\Sveca`.

![Sati učenja](slike/sati.png)

## Instalacija

**Najlakše:** preuzmi `Sveca.zip` sa stranice [Releases](../../releases), raspakuj ga u neku fasciklu (npr. Dokumenti) i pokreni `Sveca.exe`.

> Windows može da prikaže „Windows protected your PC" jer program nije digitalno potpisan. Klikni **More info → Run anyway**.

**Iz izvornog koda** (kompajler je već u Windowsu):

```powershell
git clone https://github.com/pexa420/sveca.git
cd sveca
powershell -ExecutionPolicy Bypass -File napravi.ps1
```

Program ide u `%LOCALAPPDATA%\Programs\Sveca`, sa prečicom na Desktopu i u Start meniju.

**Treba ti:** Windows 10 ili 11 (64-bit) i WebView2 Runtime (već je u Windowsu 11).

## Kako je napravljena

- `host/Sveca.cs`: C# program (WinForms + WebView2), kompajlira ga `csc.exe` koji dolazi sa Windowsom. On šalje „otkucaj" svakih pola sekunde, jer stranica u minimizovanom prozoru usporava svoje tajmere.
- `app/js/engine.js`: logika tajmera, čista i pokrivena testovima. Zvuci se prave u kodu (Web Audio), bez audio fajlova.
- Testovi: `node --test test/logic.test.mjs` i `node test/e2e.mjs`.

## Licenca

MIT, vidi [LICENSE](LICENSE). Fajlovi u `host/lib` su Microsoftovi WebView2 SDK DLL-ovi (NuGet paket `Microsoft.Web.WebView2`) i važi za njih Microsoftova licenca tog paketa.
