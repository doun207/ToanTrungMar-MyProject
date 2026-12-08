const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const VN_DATE_FMT = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: VN_TIME_ZONE,
});

const VN_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: VN_TIME_ZONE,
});

const VN_DATETIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: VN_TIME_ZONE,
});

const VN_HOUR_FMT = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  hourCycle: 'h23',
  timeZone: VN_TIME_ZONE,
});

const VN_YMD_FMT = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: VN_TIME_ZONE,
});

const customFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getCachedFormatter(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = customFormatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    if (customFormatterCache.size < 40) {
      customFormatterCache.set(key, fmt);
    }
  }
  return fmt;
}

function toValidDate(input: Date | string | number): Date | null {
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Trả về YYYY-MM-DD theo múi giờ Việt Nam (dùng singleton Intl.DateTimeFormat).
 */
export function formatVnYmd(input: Date | string | number): string {
  const date = toValidDate(input);
  if (!date) return '';
  try {
    return VN_YMD_FMT.format(date);
  } catch {
    return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

/**
 * Định dạng ngày theo múi giờ Việt Nam (Asia/Ho_Chi_Minh), an toàn cho SSR hydration.
 */
export function formatVnDate(
  input: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(input);
  if (!date) return '';
  try {
    if (!options) return VN_DATE_FMT.format(date);
    return getCachedFormatter('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...options,
      timeZone: VN_TIME_ZONE,
    }).format(date);
  } catch {
    return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

/**
 * Định dạng giờ:phút theo múi giờ Việt Nam (Asia/Ho_Chi_Minh), an toàn cho SSR hydration.
 */
export function formatVnTime(
  input: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(input);
  if (!date) return '';
  try {
    if (!options) return VN_TIME_FMT.format(date);
    return getCachedFormatter('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      ...options,
      timeZone: VN_TIME_ZONE,
    }).format(date);
  } catch {
    return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(11, 16);
  }
}

/**
 * Định dạng ngày và giờ theo múi giờ Việt Nam (Asia/Ho_Chi_Minh), an toàn cho SSR hydration.
 */
export function formatVnDateTime(
  input: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(input);
  if (!date) return '';
  try {
    if (!options) return VN_DATETIME_FMT.format(date);
    return getCachedFormatter('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...options,
      timeZone: VN_TIME_ZONE,
    }).format(date);
  } catch {
    const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString();
    return `${shifted.slice(0, 10)} ${shifted.slice(11, 16)}`;
  }
}

/**
 * Lấy giờ hiện tại (0-23) theo múi giờ Việt Nam (Asia/Ho_Chi_Minh), tránh lệch SSR vs client.
 */
export function getVnHour(input: Date | string | number = new Date()): number {
  const date = toValidDate(input) ?? new Date();
  try {
    const hourStr = VN_HOUR_FMT.format(date);
    const parsed = Number.parseInt(hourStr, 10);
    if (Number.isFinite(parsed)) {
      return parsed % 24;
    }
  } catch {
    // fallback below
  }
  return (date.getUTCHours() + 7) % 24;
}
