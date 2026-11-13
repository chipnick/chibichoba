# Chibi Studio

Редактор 3D chibi-фігурок із пресетами зовнішності та експортом STL для друку.

## Запуск

Потрібні **Node.js 22.12+** та npm.

```bash
git clone https://github.com/chipnick/chibichoba.git
cd chibichoba
npm ci
npm run dev
```

Відкрийте адресу з термінала — зазвичай http://localhost:5173.

## Команди

```bash
npm test             # перевірки
npm run build        # production-збірка в dist/
npm run preview      # перегляд збірки
npm run export:sample # приклад STL у examples/
```

## Експорт STL

Оберіть зовнішність → відкрийте Production tools → Prepare print mesh → Download STL. Одиниці — міліметри. Перед друком перевірте орієнтацію та підтримки у слайсері.

## Власні компоненти

GLB/STL можна додавати через `npm run assets:import`. Формат опису та приклади: [docs/asset-pipeline.md](docs/asset-pipeline.md).
