# Безмін

Вага, тренд і добова ціль. Частина сімейства «Господа» разом із [Коморою](https://github.com/sdhnik/komora) й [Піччю](https://github.com/sdhnik/pich); працює на спільному ядрі [hospoda-core](https://github.com/sdhnik/hospoda) (тег 1.1.0).

https://sdhnik.github.io/bezmin/

- **Сьогодні:** щоранку вага й питання «вчора були перекуси?» (ні / малий / середній / великий). Після запису — графік за 7 днів і калібрування.
- **Тренд:** згладжена вага (EWMA, α = 0,1), темп за тиждень, відстань до цілі, тижні.
- **Ціль:** бажана вага й темп 0,25–1% на тиждень; добова ціль — оцінка за формулою Міффліна–Сан Жеора × активність з розкладу тренувань, поки Піч не знає калорій страв.
- **Тренування:** звичайний тиждень (відпочинок / легке / важке) і зміна окремого дня.

Архітектура, рішення й етапи — у документі «Господа — архітектура».

## Дані

Таблиця «Господа», вкладки, які пише Безмін:

| Вкладка | Ключ | Що |
| --- | --- | --- |
| `weights` | дата | `kg`, `snackYesterday` (none / small / medium / large) |
| `trainingWeek` | день тижня 1–7 | `load` (rest / easy / hard) |
| `trainingOverrides` | дата | `load` для одного дня |
| `dietTarget` | понеділок тижня | `targetKcalDay`, `proteinMinG`, `loadBonus`, `phase`, `goalKg`, `ratePctWeek` — це читає Піч |
| `settings` | `bezmin.profile`, `bezmin.goal` | JSON: зріст, рік, стать; бажана вага й темп |

Локальна копія — IndexedDB `hospoda-bezmin`; зміни йдуть через чергу ядра й відправляються, коли є вхід і зв'язок.

## Розробка

```bash
npm install
npm test          # розрахунки й робота з даними
npm run dev       # http://localhost:5173/bezmin/
npm run build
```

Кожен пуш у `main`: тести → збірка → GitHub Pages (**Settings → Pages → Source: GitHub Actions**).
