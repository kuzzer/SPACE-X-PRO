/**
 * Utility functions for Sri Lanka Standard Time (SLST / Asia/Colombo, UTC+05:30)
 */

export interface SriLankanTime {
  hour: string;
  minute: string;
  second: string;
  timeString: string; // HH:mm (24-hour format)
  fullTimeString: string; // HH:mm:ss
  dateStr: string; // YYYY-MM-DD in Sri Lankan timezone
  displayTime12h: string; // e.g. "05:30 AM"
}

export const getSriLankanTime = (date: Date = new Date()): SriLankanTime => {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Colombo',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = formatter.formatToParts(date);
    const hour = parts.find((p) => p.type === 'hour')?.value || '00';
    const minute = parts.find((p) => p.type === 'minute')?.value || '00';
    const second = parts.find((p) => p.type === 'second')?.value || '00';

    const dateFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const dateStr = dateFormatter.format(date);

    // 12-hour display helper
    const hNum = parseInt(hour, 10);
    const ampm = hNum >= 12 ? 'PM' : 'AM';
    const h12 = hNum % 12 || 12;
    const displayTime12h = `${String(h12).padStart(2, '0')}:${minute} ${ampm}`;

    return {
      hour,
      minute,
      second,
      timeString: `${hour}:${minute}`,
      fullTimeString: `${hour}:${minute}:${second}`,
      dateStr,
      displayTime12h,
    };
  } catch {
    // Robust fallback: UTC + 5 hours 30 minutes
    const slOffsetMs = (5 * 60 + 30) * 60 * 1000;
    const slDate = new Date(date.getTime() + slOffsetMs);
    const hour = String(slDate.getUTCHours()).padStart(2, '0');
    const minute = String(slDate.getUTCMinutes()).padStart(2, '0');
    const second = String(slDate.getUTCSeconds()).padStart(2, '0');
    const dateStr = slDate.toISOString().slice(0, 10);

    const hNum = parseInt(hour, 10);
    const ampm = hNum >= 12 ? 'PM' : 'AM';
    const h12 = hNum % 12 || 12;
    const displayTime12h = `${String(h12).padStart(2, '0')}:${minute} ${ampm}`;

    return {
      hour,
      minute,
      second,
      timeString: `${hour}:${minute}`,
      fullTimeString: `${hour}:${minute}:${second}`,
      dateStr,
      displayTime12h,
    };
  }
};

/**
 * Formats a 24-hour "HH:mm" time string into 12-hour format with AM/PM
 * e.g. "05:30" -> "05:30 AM", "17:00" -> "05:00 PM"
 */
export const format12Hour = (timeHHMM: string): string => {
  if (!timeHHMM || !timeHHMM.includes(':')) return timeHHMM;
  const [hStr, mStr] = timeHHMM.split(':');
  const hNum = parseInt(hStr, 10);
  if (isNaN(hNum)) return timeHHMM;
  const ampm = hNum >= 12 ? 'PM' : 'AM';
  const h12 = hNum % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr || '00'} ${ampm}`;
};
