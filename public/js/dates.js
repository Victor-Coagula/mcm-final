function formatCalendarDate(value) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function describeSchedule(item, isResult) {
  const lines = [];
  if (isResult) {
    if (item.examDate) lines.push(`Exame: ${formatCalendarDate(item.examDate)}`);
    return lines;
  }
  if (item.registrationStart && item.registrationEnd) {
    lines.push(`Inscrições: ${formatCalendarDate(item.registrationStart)} a ${formatCalendarDate(item.registrationEnd)}`);
  } else if (item.registrationStart) {
    lines.push(`Inscrições a partir de ${formatCalendarDate(item.registrationStart)}`);
  } else if (item.registrationEnd) {
    lines.push(`Inscrições até ${formatCalendarDate(item.registrationEnd)}`);
  }
  return lines;
}
