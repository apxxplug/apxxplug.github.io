"use strict";
// Landing page: the HTML holds the English text, this switches to Polish. Screenshots follow the language (site.js).
const { t, lang } = setupLang({
  pl: {
    control: "Steruj", control_toy: "Steruj zabawką", download: "Pobierz APK",
    h1a: "Twoja zabawka, Twoje zasady.", h1b: "Blisko i z daleka.",
    pitch: "Darmowa aplikacja open source na Androida do XMoment AP81. Płynne wzorce, sterowanie przez link i obsługa Intiface. Bez konta, bez chmury.",
    note: "Android 10 lub nowszy · za darmo · open source",
    k_share: "Sterowanie zdalne", h_share: "Udostępnij linkiem lub kodem QR",
    p_share: "Wyślij link albo pokaż kod QR. Kto go otworzy, steruje Twoimi zabawkami z apki lub dowolnej przeglądarki. Szyfrowanie end-to-end, a jedno dotknięcie wszystko zatrzymuje.",
    k_control: "Sterowanie", h_control: "Wiele sposobów zabawy",
    p_control: "Suwaki poziome, pionowe lub mieszane albo pad 2D. Moc stała lub opadająca, biblioteka wzorców z tempem i własne wzorce tworzone na żywo.",
    k_chat: "Czat", h_chat: "Rozmawiajcie w trakcie",
    p_chat: "Każdy pokój ma czat. Wiadomości są szyfrowane i podpisane, i nigdzie nie są zapisywane: znikają, gdy wyjdziesz.",
    k_theme: "Wygląd", h_theme: "Jasny, ciemny, Twoje kolory",
    p_theme: "Dopasowuje się do motywu systemu i kolorów Material You albo wybierz własny akcent.",
    h_private: "Prywatność od podstaw",
    t_account: "Bez konta", d_account: "Nie trzeba się rejestrować. Twoja nazwa jest losowa, chyba że ją zmienisz.",
    t_cloud: "Bez chmury", d_cloud: "Pokój istnieje tylko, gdy udostępniasz. Serwery po drodze widzą zaszyfrowany szum.",
    t_open: "Open source", d_open: "Cały kod jest na GitHubie, łącznie z protokołem, więc każdy może go sprawdzić.",
    t_intiface: "Gotowa na Intiface", d_intiface: "Działa z Intiface Central i wszystkim, co powstało dla buttplug.io: grami, filmami, skryptami.",
    h_band: "Masz link?", p_band: "Otwórz go w telefonie albo tutaj w przeglądarce. Zabawki udostępnione wszystkim są na liście publicznej.",
    source: "Kod źródłowy", protocol: "Protokół", unofficial: "Nieoficjalna, niezwiązana z XMoment.",
    alt_toys: "Lista zabawek w apce", alt_share: "Udostępnianie zabawek linkiem i kodem QR", alt_control: "Sterowanie zabawką suwakami i wzorcami",
    alt_chat: "Czat w pokoju", alt_theme: "Opcje wyglądu z motywem i kolorem akcentu",
    version: "Wersja", notes: "Informacje o wydaniu", install_hint: "Android zapyta, czy zezwolić przeglądarce na instalowanie aplikacji: zezwól raz.",
  },
});
if (lang !== "en") document.querySelectorAll("img[data-alt]").forEach(i => i.alt = t(i.dataset.alt));
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); } }),
  { rootMargin: "0px 0px -8% 0px" });
document.querySelectorAll(".reveal").forEach(e => seen.observe(e));
