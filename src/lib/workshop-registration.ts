export function workshopRegistrationError(workshop: {
  status: string;
  startDate: Date | string;
}) {
  if (workshop.status !== 'OPEN') {
    return 'This workshop is closed for registration.';
  }

  if (new Date(workshop.startDate).getTime() <= Date.now()) {
    return 'This workshop has already started and registration is closed.';
  }

  return null;
}
