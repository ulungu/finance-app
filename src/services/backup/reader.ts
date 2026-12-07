/**
 * Sheet values → database snapshot with validation (format v1, section 5).
 * Works on plain cell arrays, so the same code reads the Sheets API and, later, an .xlsx file.
 */
import type { Account, Budget, Category, Debt, Rate, Transaction } from '@/db/schema';
import type { CurrencyCode } from '@/domain/currency';
import { normHeader, parseBool, parseDate, parseMoney, parseNumber, text, type Cell } from './cells';
import {
  FORMAT_ID,
  FORMAT_VERSION,
  PORTABLE_SETTINGS,
  SHEETS,
  parseCurrency,
  parseEnum,
  type SettingRow,
  type SheetKey,
  type Snapshot,
} from './format';
import { computeBalances } from './writer';

export interface Issue {
  sheet: string;
  /** 1-based row number as seen in Google Sheets (header is row 1). */
  row?: number;
  message: string;
}

export interface ReadSummary {
  exportedAt: string | null;
  formatVersion: number;
  counts: Record<Exclude<SheetKey, 'info'>, number>;
  firstDate: string | null;
  lastDate: string | null;
  /** Rows dropped because of errors. */
  skipped: number;
  incomplete: boolean;
}

export type ReadResult =
  | { ok: false; fatal: string }
  | { ok: true; snapshot: Snapshot; errors: Issue[]; warnings: Issue[]; summary: ReadSummary };

export interface ReadOptions {
  newId: () => string;
  now?: string;
}

type Values = Partial<Record<string, Cell[][]>>;

/** Finds columns by header text; case and spaces do not matter. */
class Sheet {
  private index = new Map<string, number>();
  constructor(
    readonly name: string,
    readonly rows: Cell[][],
  ) {
    (rows[0] ?? []).forEach((h, i) => {
      const k = normHeader(h);
      if (k && !this.index.has(k)) this.index.set(k, i);
    });
  }
  has(header: string): boolean {
    return this.index.has(normHeader(header));
  }
  missing(headers: string[]): string[] {
    return headers.filter((h) => !this.has(h));
  }
  /** Data rows with their sheet row numbers, empty rows skipped. */
  data(): { n: number; get: (header: string) => Cell }[] {
    return this.rows.slice(1).flatMap((r, i) =>
      r.some((c) => text(c) !== '')
        ? [{ n: i + 2, get: (h: string) => { const idx = this.index.get(normHeader(h)); return idx == null ? null : (r[idx] ?? null); } }]
        : [],
    );
  }
}

const str = (v: Cell): string | null => (text(v) === '' ? null : text(v));

export function readWorkbook(values: Values, opts: ReadOptions): ReadResult {
  const now = opts.now ?? new Date().toISOString();
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  let skipped = 0;
  const err = (sheet: string, row: number | undefined, message: string) => {
    errors.push({ sheet, row, message });
  };
  const warn = (sheet: string, row: number | undefined, message: string) => warnings.push({ sheet, row, message });

  // 1–3. Is this our file, which version, was it written completely?
  const infoRows = values[SHEETS.info];
  if (!infoRows) return { ok: false, fatal: 'Это не резервная копия приложения: нет листа «Инфо».' };
  const info = new Map(infoRows.map((r) => [normHeader(r[0] ?? ''), r[1] ?? null]));
  if (text(info.get(normHeader('Формат')) ?? '') !== FORMAT_ID) return { ok: false, fatal: 'Это не резервная копия приложения.' };
  const version = parseNumber(info.get(normHeader('Версия формата')) ?? null) ?? 0;
  if (version > FORMAT_VERSION) return { ok: false, fatal: 'Копия сделана более новой версией приложения. Обновите приложение.' };
  if (version < 1) return { ok: false, fatal: 'Не удалось определить версию формата копии.' };
  const incomplete = text(info.get(normHeader('Состояние')) ?? '') !== 'готово';
  if (incomplete) warn(SHEETS.info, undefined, 'Копия могла записаться не полностью. Предыдущую версию можно взять в истории версий Google Таблицы.');
  const exportedAt = str(info.get(normHeader('Выгружено')) ?? null);

  // 4. Structure.
  const sheet = (key: Exclude<SheetKey, 'info'>, required: string[], mandatory: boolean): Sheet | null => {
    const rows = values[SHEETS[key]];
    if (!rows) {
      if (mandatory) err(SHEETS[key], undefined, 'Нет листа');
      else warn(SHEETS[key], undefined, 'Нет листа, восстанавливаем без него');
      return null;
    }
    const sh = new Sheet(SHEETS[key], rows);
    const miss = sh.missing(required);
    if (miss.length) {
      const msg = `Нет обязательных колонок: ${miss.join(', ')}`;
      if (mandatory) err(sh.name, 1, msg);
      else warn(sh.name, 1, `${msg}. Лист пропущен`);
      return null;
    }
    return sh;
  };

  const shAccounts = sheet('accounts', ['Название', 'Тип', 'Валюта'], true);
  const shCategories = sheet('categories', ['Тип', 'Название'], true);
  const shTx = sheet('transactions', ['Дата', 'Тип', 'Сумма', 'Валюта'], true);
  const shDebts = sheet('debts', ['Кто', 'Направление', 'Сумма', 'Валюта'], false);
  const shBudgets = sheet('budgets', ['Месяц', 'Лимит'], false);
  const shRates = sheet('rates', ['Дата', 'Валюта', 'Курс к PRB'], false);
  const shSettings = sheet('settings', ['Ключ', 'Значение JSON'], false);
  if (!shAccounts || !shCategories || !shTx) {
    return { ok: false, fatal: errors.map((e) => `${e.sheet}: ${e.message}`).join('\n') };
  }

  const stamp = (get: (h: string) => Cell) => ({
    createdAt: str(get('Создано')) ?? now,
    updatedAt: str(get('Изменено')) ?? now,
  });
  const bool = (sheetName: string, n: number, v: Cell, def: boolean, label: string) => {
    const b = parseBool(v);
    if (b === undefined) {
      warn(sheetName, n, `«${label}»: не понятно значение «${text(v)}», взято «${def ? 'да' : 'нет'}»`);
      return def;
    }
    return b ?? def;
  };
  const uniqueId = (seen: Set<string>, sheetName: string, n: number, raw: Cell): string | null => {
    const id = str(raw) ?? opts.newId();
    if (seen.has(id)) {
      err(sheetName, n, `ID ${id} повторяется`);
      return null;
    }
    seen.add(id);
    return id;
  };

  // 5. Rows. Accounts.
  const accounts: Account[] = [];
  const accIds = new Set<string>();
  for (const { n, get } of shAccounts.data()) {
    const name = str(get('Название'));
    const type = parseEnum('accountType', get('Тип'));
    const currency = parseCurrency(get('Валюта'));
    const opening = get('Начальный остаток') === null || text(get('Начальный остаток')) === '' ? 0 : parseMoney(get('Начальный остаток'));
    if (!name || !type || !currency || opening === null) {
      err(shAccounts.name, n, !name ? 'Нет названия' : !type ? 'Неизвестный тип счёта' : !currency ? 'Неизвестная валюта' : 'Начальный остаток не число');
      skipped++;
      continue;
    }
    const id = uniqueId(accIds, shAccounts.name, n, get('ID'));
    if (!id) { skipped++; continue; }
    accounts.push({
      id,
      name,
      type,
      currency,
      icon: str(get('Иконка')) ?? 'wallet',
      color: str(get('Цвет')) ?? '#4B57C8',
      description: str(get('Описание')),
      initialBalance: type === 'debt' ? -Math.abs(opening) : opening,
      creditLimit: parseMoney(get('Кредитный лимит')),
      goalAmount: parseMoney(get('Цель')),
      includeInTotal: bool(shAccounts.name, n, get('В общем балансе'), true, 'В общем балансе'),
      isMain: bool(shAccounts.name, n, get('Основной'), false, 'Основной'),
      archived: bool(shAccounts.name, n, get('Архив'), false, 'Архив'),
      sortOrder: parseNumber(get('Порядок')) ?? accounts.length,
      deleted: bool(shAccounts.name, n, get('Удалено'), false, 'Удалено'),
      ...stamp(get),
    });
  }
  const mains = accounts.filter((a) => a.isMain);
  if (mains.length > 1) {
    mains.slice(1).forEach((a) => (a.isMain = false));
    warn(shAccounts.name, undefined, `Несколько основных счетов, основным оставлен «${mains[0]!.name}»`);
  }

  // Categories (parents may be given by ID or, for new rows, by name in «Категория»).
  const categories: Category[] = [];
  const catIds = new Set<string>();
  const parentNames = new Map<string, string>();
  for (const { n, get } of shCategories.data()) {
    const kind = parseEnum('categoryKind', get('Тип'));
    const name = str(get('Название'));
    if (!kind || !name) {
      err(shCategories.name, n, !kind ? 'Неизвестный тип категории' : 'Нет названия');
      skipped++;
      continue;
    }
    const id = uniqueId(catIds, shCategories.name, n, get('ID'));
    if (!id) { skipped++; continue; }
    const parentName = str(get('Категория'));
    if (!str(get('ID родителя')) && parentName) parentNames.set(id, parentName);
    categories.push({
      id,
      kind,
      name,
      icon: str(get('Иконка')) ?? 'tag',
      color: str(get('Цвет')) ?? '#4B57C8',
      parentId: str(get('ID родителя')),
      archived: bool(shCategories.name, n, get('Архив'), false, 'Архив'),
      sortOrder: parseNumber(get('Порядок')) ?? categories.length,
      deleted: bool(shCategories.name, n, get('Удалено'), false, 'Удалено'),
      ...stamp(get),
    });
  }
  const byName = <T extends { id: string; name: string }>(list: T[], name: string): T | 'ambiguous' | null => {
    const found = list.filter((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
    return found.length === 1 ? found[0]! : found.length > 1 ? 'ambiguous' : null;
  };
  const catById = new Map(categories.map((c) => [c.id, c]));
  for (const [id, pName] of parentNames) {
    const c = catById.get(id)!;
    const p = byName(categories.filter((x) => !x.parentId && x.id !== id && !parentNames.has(x.id)), pName);
    if (p && p !== 'ambiguous') c.parentId = p.id;
    else warn(SHEETS.categories, undefined, `«${c.name}»: родитель «${pName}» ${p === 'ambiguous' ? 'неоднозначен' : 'не найден'}, категория станет верхнего уровня`);
  }
  // Nesting and kind rules.
  const badCats = new Set<string>();
  for (const c of categories) {
    if (!c.parentId) continue;
    const p = catById.get(c.parentId);
    if (!p) err(SHEETS.categories, undefined, `«${c.name}»: родительская категория не найдена`);
    else if (p.parentId) err(SHEETS.categories, undefined, `«${c.name}»: у родителя «${p.name}» есть свой родитель (вложенность больше одной)`);
    else if (p.kind !== c.kind) err(SHEETS.categories, undefined, `«${c.name}»: тип не совпадает с родителем «${p.name}»`);
    else continue;
    badCats.add(c.id);
  }
  const goodCategories = categories.filter((c) => !badCats.has(c.id));
  skipped += badCats.size;
  const goodCatById = new Map(goodCategories.map((c) => [c.id, c]));

  // Debts (before operations: operations may point to them).
  const debts: Debt[] = [];
  const debtIds = new Set<string>();
  for (const { n, get } of shDebts?.data() ?? []) {
    const person = str(get('Кто'));
    const direction = parseEnum('debtDirection', get('Направление'));
    const amount = parseMoney(get('Сумма'));
    const currency = parseCurrency(get('Валюта'));
    if (!person || !direction || amount === null || amount <= 0 || !currency) {
      err(SHEETS.debts, n, !person ? 'Нет имени' : !direction ? 'Неизвестное направление' : !currency ? 'Неизвестная валюта' : 'Сумма должна быть больше нуля');
      skipped++;
      continue;
    }
    const id = uniqueId(debtIds, SHEETS.debts, n, get('ID'));
    if (!id) { skipped++; continue; }
    const repaid = parseMoney(get('Возвращено')) ?? 0;
    if (repaid > amount) warn(SHEETS.debts, n, '«Возвращено» больше суммы долга');
    debts.push({
      id,
      person,
      direction,
      amount,
      currency,
      repaidAmount: repaid,
      dueDate: parseDate(get('Вернуть до')),
      closed: bool(SHEETS.debts, n, get('Закрыт'), false, 'Закрыт'),
      includeInFinances: bool(SHEETS.debts, n, get('В моих финансах'), true, 'В моих финансах'),
      comment: str(get('Комментарий')),
      deleted: false,
      ...stamp(get),
    });
  }
  const debtSet = new Set(debts.map((d) => d.id));

  // Operations.
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const transactions: Transaction[] = [];
  const txIds = new Set<string>();
  const findAccount = (n: number, idCell: Cell, nameCell: Cell, label: string): Account | null => {
    const id = str(idCell);
    if (id) {
      const a = accById.get(id);
      if (!a) err(SHEETS.transactions, n, `${label}: счёт с ID ${id} не найден`);
      return a ?? null;
    }
    const name = str(nameCell);
    if (!name) {
      err(SHEETS.transactions, n, `${label}: не указан`);
      return null;
    }
    const a = byName(accounts, name);
    if (a === 'ambiguous') err(SHEETS.transactions, n, `${label}: «${name}» неоднозначно, счетов с таким именем несколько`);
    else if (!a) err(SHEETS.transactions, n, `${label}: счёт «${name}» не найден`);
    return a && a !== 'ambiguous' ? a : null;
  };
  const findCategory = (n: number, idCell: Cell, nameCell: Cell, pool: Category[], label: string): Category | null | undefined => {
    const id = str(idCell);
    if (id) {
      const c = goodCatById.get(id);
      if (!c) err(SHEETS.transactions, n, `${label} с ID ${id} не найдена`);
      return c ?? null;
    }
    const name = str(nameCell);
    if (!name) return undefined;
    const c = byName(pool, name);
    if (c === 'ambiguous') err(SHEETS.transactions, n, `${label} «${name}» неоднозначна`);
    else if (!c) err(SHEETS.transactions, n, `${label} «${name}» не найдена`);
    return c && c !== 'ambiguous' ? c : null;
  };

  for (const { n, get } of shTx.data()) {
    const before = errors.length;
    const date = parseDate(get('Дата'));
    const type = parseEnum('txType', get('Тип'));
    const amount = parseMoney(get('Сумма'));
    let currency = parseCurrency(get('Валюта'));
    if (!date) err(SHEETS.transactions, n, 'Неверная дата');
    if (!type) err(SHEETS.transactions, n, 'Неизвестный тип операции');
    if (amount === null || amount <= 0) err(SHEETS.transactions, n, 'Сумма должна быть числом больше нуля');
    if (!currency) err(SHEETS.transactions, n, 'Неизвестная валюта');
    const account = findAccount(n, get('ID счёта'), get('Счёт'), 'Счёт');
    if (errors.length > before || !date || !type || amount === null || !currency || !account) {
      skipped++;
      continue;
    }

    let categoryId: string | null = null;
    let subcategoryId: string | null = null;
    let toAccountId: string | null = null;
    let toAmount: number | null = null;
    let rate = parseNumber(get('Курс'));
    let accountAmount = parseMoney(get('Сумма по счёту'));

    if (type === 'expense' || type === 'income') {
      const tops = goodCategories.filter((c) => !c.parentId && c.kind === type);
      const cat = findCategory(n, get('ID категории'), get('Категория'), tops, 'Категория');
      if (cat === undefined) err(SHEETS.transactions, n, 'Не указана категория');
      else if (cat && cat.kind !== type) err(SHEETS.transactions, n, `Категория «${cat.name}» другого типа`);
      else if (cat && cat.parentId) err(SHEETS.transactions, n, `«${cat.name}» — подкатегория, а не категория`);
      if (cat) {
        categoryId = cat.id;
        const sub = findCategory(n, get('ID подкатегории'), get('Подкатегория'), goodCategories.filter((c) => c.parentId === cat.id), 'Подкатегория');
        if (sub && sub.parentId !== cat.id) err(SHEETS.transactions, n, `Подкатегория «${sub.name}» не принадлежит «${cat.name}»`);
        if (sub) subcategoryId = sub.id;
      }
      if (currency !== account.currency && accountAmount === null) {
        err(SHEETS.transactions, n, 'Валюта не совпадает с валютой счёта, а «Сумма по счёту» не указана');
      }
      if (currency === account.currency) accountAmount = null;
    } else if (type === 'transfer') {
      const to = findAccount(n, get('ID счёта-получателя'), get('На счёт'), 'Счёт-получатель');
      toAmount = parseMoney(get('Сумма зачисления'));
      if (to && to.id === account.id) err(SHEETS.transactions, n, 'Перевод на тот же счёт');
      if (toAmount === null || toAmount <= 0) err(SHEETS.transactions, n, 'Нет суммы зачисления');
      if (currency !== account.currency) {
        warn(SHEETS.transactions, n, `Валюта перевода ${currency} заменена на валюту счёта ${account.currency}`);
        currency = account.currency;
      }
      if (to && toAmount) {
        toAccountId = to.id;
        // Both amounts are stored explicitly; the rate only has to agree with them.
        if (to.currency === account.currency) rate = rate ?? null;
        else if (rate === null || Math.abs(Math.round(amount * rate) - toAmount) > 1) {
          if (rate !== null) warn(SHEETS.transactions, n, 'Курс не совпадал с суммами и пересчитан из сумм');
          rate = Number((toAmount / amount).toFixed(6));
        }
      }
      accountAmount = null;
    } else {
      accountAmount = null;
    }

    let debtId = str(get('ID долга'));
    if (debtId && !debtSet.has(debtId)) {
      warn(SHEETS.transactions, n, 'Ссылка на несуществующий долг убрана');
      debtId = null;
    }
    if (errors.length > before) {
      skipped++;
      continue;
    }
    const id = uniqueId(txIds, SHEETS.transactions, n, get('ID'));
    if (!id) { skipped++; continue; }
    transactions.push({
      id,
      type,
      date,
      time: str(get('Время')),
      accountId: account.id,
      categoryId,
      subcategoryId,
      amount,
      currency,
      accountAmount,
      toAccountId,
      toAmount,
      rate: type === 'transfer' ? rate : accountAmount !== null ? rate : null,
      note: str(get('Заметка')),
      debtId,
      deleted: false,
      ...stamp(get),
    });
  }

  // Budgets.
  const budgets: Budget[] = [];
  const budgetIds = new Set<string>();
  for (const { n, get } of shBudgets?.data() ?? []) {
    const month = text(get('Месяц'));
    const limit = parseMoney(get('Лимит'));
    const categoryId = str(get('ID категории'));
    const accountId = str(get('ID счёта'));
    if (!/^\d{4}-\d{2}$/.test(month) || limit === null || limit < 0) {
      err(SHEETS.budgets, n, !/^\d{4}-\d{2}$/.test(month) ? 'Месяц должен быть в виде 2026-12' : 'Лимит не число');
      skipped++;
      continue;
    }
    if ((categoryId && !goodCatById.has(categoryId)) || (accountId && !accById.has(accountId))) {
      err(SHEETS.budgets, n, 'Ссылка на несуществующую категорию или счёт');
      skipped++;
      continue;
    }
    const id = uniqueId(budgetIds, SHEETS.budgets, n, get('ID'));
    if (!id) { skipped++; continue; }
    budgets.push({ id, month, categoryId, accountId, limitAmount: limit, deleted: false, ...stamp(get) });
  }

  // Rates: key is date + currency.
  const rates: Rate[] = [];
  const rateKeys = new Set<string>();
  for (const { n, get } of shRates?.data() ?? []) {
    const date = parseDate(get('Дата'));
    const currency = parseCurrency(get('Валюта'));
    const value = parseNumber(get('Курс к PRB'));
    if (!date || !currency || value === null || value <= 0) {
      err(SHEETS.rates, n, 'Неверная дата, валюта или курс');
      skipped++;
      continue;
    }
    const key = `${date}|${currency}`;
    if (rateKeys.has(key)) {
      err(SHEETS.rates, n, `Курс ${currency} на ${date} повторяется`);
      skipped++;
      continue;
    }
    rateKeys.add(key);
    rates.push({
      date,
      currency: currency as CurrencyCode,
      rateToPrb: value,
      source: parseEnum('rateSource', get('Источник')) ?? 'manual',
      updatedAt: str(get('Изменено')) ?? now,
    });
  }

  // Settings.
  const settings: SettingRow[] = [];
  for (const { n, get } of shSettings?.data() ?? []) {
    const key = text(get('Ключ'));
    const value = text(get('Значение JSON'));
    if (!(key in PORTABLE_SETTINGS)) {
      warn(SHEETS.settings, n, `Незнакомая настройка «${key}» пропущена`);
      continue;
    }
    try {
      JSON.parse(value);
      settings.push({ key, value });
    } catch {
      warn(SHEETS.settings, n, `Настройка «${key}»: значение не прочитано, пропущена`);
    }
  }

  const snapshot: Snapshot = { accounts, categories: goodCategories, transactions, debts, budgets, rates, settings };

  // 7. Cross-checks with «Инфо» and «Остаток сейчас».
  const expectCount = (label: string, actual: number) => {
    const v = parseNumber(info.get(normHeader(`Строк: ${label}`)) ?? null);
    if (v !== null && v !== actual) warn(SHEETS.info, undefined, `${label}: в файле указано ${v} строк, прочитано ${actual}`);
  };
  expectCount(SHEETS.accounts, accounts.length);
  expectCount(SHEETS.categories, goodCategories.length);
  expectCount(SHEETS.transactions, transactions.length);
  const sum = parseNumber(info.get(normHeader('Сумма операций, копеек')) ?? null);
  const actualSum = transactions.reduce((s, t) => s + t.amount, 0);
  if (sum !== null && sum !== actualSum) warn(SHEETS.info, undefined, 'Сумма операций не совпадает с записанной: похоже, файл правили вручную');
  const balances = computeBalances(snapshot);
  for (const { get } of shAccounts.data()) {
    const id = str(get('ID'));
    const stated = parseMoney(get('Остаток сейчас'));
    const a = id ? accById.get(id) : undefined;
    if (!a || stated === null) continue;
    const actual = balances.get(a.id) ?? 0;
    if (actual !== stated) {
      warn(SHEETS.accounts, undefined, `Остаток «${a.name}» по операциям ${(actual / 100).toFixed(2)}, в файле ${(stated / 100).toFixed(2)}: похоже, файл правили вручную`);
    }
  }

  const dates = transactions.map((t) => t.date).sort();
  return {
    ok: true,
    snapshot,
    errors,
    warnings,
    summary: {
      exportedAt,
      formatVersion: version,
      counts: {
        accounts: accounts.length,
        categories: goodCategories.length,
        transactions: transactions.length,
        debts: debts.length,
        budgets: budgets.length,
        rates: rates.length,
        settings: settings.length,
      },
      firstDate: dates[0] ?? null,
      lastDate: dates.at(-1) ?? null,
      skipped,
      incomplete,
    },
  };
}
