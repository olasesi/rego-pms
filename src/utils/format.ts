import dayjs from 'dayjs';
import relativeTimePlugin from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/ar';
import 'dayjs/locale/de';
import 'dayjs/locale/es';
import 'dayjs/locale/fr';
import 'dayjs/locale/hi';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTimePlugin);

export const formatShortDate = (value: string | Date | null | undefined, locale = 'en'): string =>
  value ? dayjs(value).locale(locale).format('YYYY-MM-DD') : '—';

export const formatDateTime = (value: string | Date | null | undefined, locale = 'en'): string =>
  value ? dayjs(value).locale(locale).format('YYYY-MM-DD HH:mm') : '—';

export const relativeTime = (value: string | Date | null | undefined, locale = 'en'): string =>
  value ? dayjs(value).locale(locale).fromNow() : '—';