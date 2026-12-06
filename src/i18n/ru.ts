/** All user-facing strings live here so other languages can be added later. */
export const ru = {
  tabs: {
    accounts: 'Счета',
    categories: 'Категории',
    transactions: 'Операции',
    budget: 'Бюджет',
    overview: 'Обзор',
  },
  accounts: {
    list: 'Счета',
    myFinances: 'Мои финансы',
    debts: 'Долги',
    add: 'Добавить счёт',
    types: { regular: 'Обычный', debt: 'Долговой', savings: 'Накопительный' },
  },
  categories: { expense: 'Расходы', income: 'Доходы', add: 'Новая категория' },
  transaction: {
    new: 'Новая операция',
    types: { expense: 'Расход', income: 'Доход', transfer: 'Перевод' },
    fromAccount: 'Со счёта',
    toCategory: 'На категорию',
    note: 'Заметка',
  },
  debts: { iOwe: 'Я должна', owedToMe: 'Мне должны', active: 'Активные', closed: 'Закрытые' },
  header: { allAccounts: 'Все счета' },
  period: {
    day: 'День',
    week: 'Неделя',
    month: 'Месяц',
    year: 'Год',
    all: 'Всё время',
    range: 'Диапазон',
    today: 'Сегодня',
    yesterday: 'Вчера',
  },
  settings: {
    title: 'Настройки',
    theme: 'Тема',
    themes: { light: 'Светлая', dark: 'Тёмная', system: 'Как в системе' },
    mainCurrency: 'Основная валюта',
    rates: 'Курсы валют',
    refreshRates: 'Обновить',
  },
  common: { save: 'Сохранить', cancel: 'Отмена', delete: 'Удалить', archive: 'В архив', soon: 'Экран в разработке' },
} as const;

export type Strings = typeof ru;
