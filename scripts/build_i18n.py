"""Builds the translated copies of the site: public/<lang>/index.html for every language in LANGS.

The English page (public/index.html) stays the single source. Every text node, alt text and label that
appears in i18n/strings.json is swapped for its translation, asset paths become absolute (the pages
live one folder deeper), and each page gets its own lang, dir, canonical URL and script messages.

Run it after the "Updated <Month YYYY>" stamp and before scripts/version_assets.py.
It fails loudly if an English string from strings.json can no longer be found in the page,
so an edit to the English text can never leave a language half translated without anyone noticing.
"""
import html
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(__file__), '..')
PUB = os.path.join(ROOT, 'public')
ENT = json.load(open(os.path.join(ROOT, 'i18n', 'strings.json'), encoding='utf-8'))

LANGS = {
    'ja': dict(name='日本語', code='JA', locale='ja_JP', dir='ltr'),
    'uz': dict(name="Oʻzbek tili", code='UZ', locale='uz_UZ', dir='ltr'),
    'ru': dict(name='Русский', code='RU', locale='ru_RU', dir='ltr'),
    'fr': dict(name='Français', code='FR', locale='fr_FR', dir='ltr'),
    'de': dict(name='Deutsch', code='DE', locale='de_DE', dir='ltr'),
    'es': dict(name='Español', code='ES', locale='es_ES', dir='ltr'),
    'ar': dict(name='العربية', code='AR', locale='ar_AR', dir='rtl'),
    'zh': dict(name='中文', code='ZH', locale='zh_CN', dir='ltr', hl='zh-Hans'),
    'ko': dict(name='한국어', code='KO', locale='ko_KR', dir='ltr'),
    'it': dict(name='Italiano', code='IT', locale='it_IT', dir='ltr'),
    'pt': dict(name='Português', code='PT', locale='pt_PT', dir='ltr'),
}
MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
UPDATED = {
    'ja': lambda m, y: f'{y}年{m}月更新',
    'uz': lambda m, y: f"Yangilangan: {y}-yil {['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentabr','oktabr','noyabr','dekabr'][m-1]}",
    'ru': lambda m, y: f"Обновлено: {['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'][m-1]} {y}",
    'fr': lambda m, y: f"Mis à jour : {['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'][m-1]} {y}",
    'de': lambda m, y: f"Aktualisiert: {['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'][m-1]} {y}",
    'es': lambda m, y: f"Actualizado: {['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][m-1]} de {y}",
    'zh': lambda m, y: f'{y} 年 {m} 月更新',
    'ko': lambda m, y: f'{y}년 {m}월 업데이트',
    'it': lambda m, y: f"Aggiornato: {['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'][m-1]} {y}",
    'pt': lambda m, y: f"Atualizado: {['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][m-1]} de {y}",
    'ar': lambda m, y: f"آخر تحديث: {['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][m-1]} {y}",
}
BY_EN = {e['en']: e for e in ENT}
SWIPE = {'ja': 'スワイプ →', 'uz': 'Suring →', 'ru': 'Листайте →', 'fr': 'Faites glisser →', 'de': 'Wischen →', 'es': 'Deslice →', 'ar': 'اسحب ←', 'zh': '滑动查看 →', 'ko': '옆으로 넘기기 →', 'it': 'Scorra →', 'pt': 'Deslize →'}

# strings handled outside the plain text swap
SCRIPT_KEYS = {  # window.T keys used by the page's script
    'copy': 'Copy', 'copied': 'Copied ✓', 'copyLabel': 'Copy email address', 'copiedLabel': 'Email address copied',
    'online': 'Back online', 'slow': 'Slow connection · photos are on the way', 'offline': "You're offline · showing the saved version",
    'enterTap': 'Tap to enter', 'enterClick': 'Click to enter', 'music': 'Music', 'loading': 'Loading',
}
SKIP = {'CTO · Japan Universal Store', 'Updated November 2026', 'Tashkent · 13:07 · GMT+5', 'Live at japanuniversal.com',
        '404 · Lost at sea.', 'This page drifted past the horizon.', 'Back home →', 'Calm · No signal.',
        "You're offline. The site will come back the moment you reconnect.", 'Try again →', 'Copied ✓', 'Email address copied',
        'Back online', 'Slow connection · photos are on the way', "You're offline · showing the saved version",
        'Tap to enter', 'Click to enter', 'Music', 'Loading'}


def t_text(s):  # text node content
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def t_attr(s):  # attribute value (the page writes apostrophes raw, so only & < > " are escaped)
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def build(lang, src):
    cfg = LANGS[lang]
    out = src
    missing = []
    for e in ENT:
        en = e['en']
        if en in SKIP:
            continue
        tr = e[lang]
        en_t = t_text(en).replace(' / ', '<br>')
        tr_t = t_text(tr).replace(' / ', '<br>')
        hits = 0
        # a text node: right after a tag, followed by optional whitespace and the next tag
        out, n = re.subn('>' + re.escape(en_t) + r'(?=\s*<)', lambda _m: '>' + tr_t, out)
        hits += n
        a, b = '="' + t_attr(en) + '"', '="' + t_attr(tr) + '"'
        hits += out.count(a)
        out = out.replace(a, b)
        if not hits:
            missing.append(en)
    if missing:
        sys.exit(f'[{lang}] English text not found in index.html (update i18n/strings.json): {missing}')

    # special pieces
    live = BY_EN['Live at japanuniversal.com'][lang].replace('japanuniversal.com', '').strip()
    out, n = re.subn(r'>Live at (?=<a )', '>' + t_text(live) + ' ', out)
    assert n == 1, 'Live at'
    city = BY_EN['Tashkent · 13:07 · GMT+5'][lang].split(' · ')[0]
    out, n = re.subn(r'(<span id="clock">)Tashkent(</span>)', lambda m: m.group(1) + t_text(city) + m.group(2), out)
    assert n == 1, 'clock'
    m = re.search(r'Updated (\w+) (\d{4})', out)
    if m:
        out = out.replace(m.group(0), t_text(UPDATED[lang](MONTHS_EN.index(m.group(1)) + 1, m.group(2))), 1)
    hero = BY_EN['CIFS student at WIUT. Aspiring entrepreneur. Tashkent, Uzbekistan.'][lang]
    out, n = re.subn(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="Turgunboev Bekhzod. {t_attr(hero)}">', out)
    assert n == 1
    out, n = re.subn(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + t_attr(hero), out)
    assert n == 1, 'og:description'
    out = re.sub(r'(<meta property="og:image:alt" content=")[^"]*', r'\g<1>' + t_attr(BY_EN['Bekhzod at sunset by the sea in Japan'][lang]), out)

    out, n = re.subn(r'content:"Swipe →"', 'content:"' + SWIPE[lang] + '"', out)
    assert n == 1, 'swipe'

    # page identity
    url = f'https://turgunboev.com/{lang}/'
    out = out.replace('<html lang="en">', f'<html lang="{cfg.get("hl", lang)}" dir="{cfg["dir"]}">', 1)
    # CJK headings: each page loads only the heavy font for its own script
    if lang in ('zh', 'ko'):
        f = {'zh': 'notosc-900-sub.woff2', 'ko': 'notokr-900-sub.woff2'}[lang]
        rng = {'zh': 'U+3000-30FF,U+3400-4DBF,U+4E00-9FFF,U+FF00-FFEF',
               'ko': 'U+1100-11FF,U+3000-303F,U+3130-318F,U+AC00-D7AF,U+FF00-FFEF'}[lang]
        out, n = re.subn(r"src:url\(fonts/notojp-900-sub\.woff2\) format\('woff2'\);unicode-range:[^}]*}",
                         f"src:url(fonts/{f}) format('woff2');unicode-range:{rng}}}", out)
        assert n == 1, 'cjk font'
    out = out.replace('<link rel="canonical" href="https://turgunboev.com/">', f'<link rel="canonical" href="{url}">', 1)
    out = out.replace('<meta property="og:url" content="https://turgunboev.com/">',
                      f'<meta property="og:url" content="{url}">\n<meta property="og:locale" content="{cfg["locale"]}">', 1)
    out = re.sub(r'<script id="langGo">.*?</script>\n?', '', out, count=1, flags=re.S)
    T = {k: BY_EN[v][lang] for k, v in SCRIPT_KEYS.items()}
    T['city'] = city
    out = out.replace('<script>window.T=window.T||{};', '<script>window.T=' + json.dumps(T, ensure_ascii=False) + ';', 1)

    # language menu: mark this language
    out = out.replace(' data-l="en" aria-current="true">', ' data-l="en">', 1)
    out = out.replace(f' data-l="{lang}">', f' data-l="{lang}" aria-current="true">', 1)
    out = out.replace('aria-label="EN, Language: English"><span class="cur">EN</span>',
                      f'aria-label="{cfg["code"]}, Language: {t_attr(cfg["name"])}"><span class="cur">{cfg["code"]}</span>', 1)

    # this page lives in /<lang>/, so relative asset paths become absolute
    out = re.sub(r'(?<=["\'(,\s])(img|js|fonts|audio)/', r'/\1/', out)
    out = out.replace('href="site.webmanifest"', 'href="/site.webmanifest"')
    return out


def main():
    src = open(os.path.join(PUB, 'index.html'), encoding='utf-8').read()
    for lang in LANGS:
        page = build(lang, src)
        d = os.path.join(PUB, lang)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(page)
        print(f'built /{lang}/')


if __name__ == '__main__':
    main()
