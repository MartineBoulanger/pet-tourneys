// Battle logs use comma-space as the team separator.
export function battleLogName(name: string) {
  return name.replace(/,\s*/g, ' - ');
}
