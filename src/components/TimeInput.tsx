type TimeInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
};

const hours = Array.from({ length: 12 }, (_, index) => String(index + 1));
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'));

export function TimeInput({ label, value, onChange, required = false }: TimeInputProps) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  const hour24 = match ? Number(match[1]) : null;
  const hour = hour24 === null ? '' : String(hour24 % 12 || 12);
  const minute = match?.[2] ?? '00';
  const period = hour24 !== null && hour24 >= 12 ? 'PM' : 'AM';

  const update = (nextHour: string, nextMinute: string, nextPeriod: string) => {
    if (!nextHour) {
      onChange('');
      return;
    }
    const nextHour24 = Number(nextHour) % 12 + (nextPeriod === 'PM' ? 12 : 0);
    onChange(`${String(nextHour24).padStart(2, '0')}:${nextMinute}`);
  };

  return (
    <div className="time-field">
      <span className="time-field-label">{label}</span>
      <div className="time-input" role="group" aria-label={label}>
        <select aria-label={`${label} hour`} value={hour} required={required}
          onChange={(event) => update(event.target.value, minute, period)}>
          <option value="">Hour</option>
          {hours.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <span aria-hidden="true">:</span>
        <select aria-label={`${label} minute`} value={minute} disabled={!hour}
          onChange={(event) => update(hour, event.target.value, period)}>
          {minutes.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select aria-label={`${label} AM or PM`} value={period} disabled={!hour}
          onChange={(event) => update(hour, minute, event.target.value)}>
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </div>
  );
}
