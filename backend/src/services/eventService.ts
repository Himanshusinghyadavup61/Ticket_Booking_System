import { ConflictError, NotFoundError, ValidationError } from '../domain/errors.js';
import type { Event, EventSearchFilters } from '../domain/types.js';
import type {
  CreateEventData,
  IEventRepository,
  UpdateEventData
} from '../repositories/eventRepository.js';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function normalizeIsoDate(value: string, fieldName: string, boundary: 'start' | 'end' = 'start'): string {
  const trimmed = value.trim();
  const normalizedInput =
    DATE_ONLY_PATTERN.test(trimmed) && boundary === 'end'
      ? `${trimmed}T23:59:59.999Z`
      : trimmed;

  const parsed = new Date(normalizedInput);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`${fieldName} must be a valid ISO date-time`);
  }
  return parsed.toISOString();
}

/**
 * Encapsulates event catalog business rules, uniqueness checks, and search validation.
 */
export class EventService {
  constructor(private readonly eventRepository: IEventRepository) {}

  createEvent(input: CreateEventData): Event {
    const eventCode = input.eventCode.trim();
    this.ensureUniqueEventCode(eventCode);

    return this.eventRepository.create({
      eventCode,
      name: input.name.trim(),
      venue: input.venue.trim(),
      category: input.category.trim().toLowerCase(),
      dateTime: normalizeIsoDate(input.dateTime, 'dateTime'),
      ticketPrice: input.ticketPrice,
      seatsAvailable: input.seatsAvailable
    });
  }

  listUpcomingEvents(): Event[] {
    return this.eventRepository.findUpcoming(new Date().toISOString());
  }

  searchEvents(filters: EventSearchFilters): Event[] {
    if (
      filters.minPrice !== undefined &&
      filters.maxPrice !== undefined &&
      filters.minPrice > filters.maxPrice
    ) {
      throw new ValidationError('minPrice cannot exceed maxPrice');
    }

    const startDate =
      filters.startDate !== undefined
        ? normalizeIsoDate(filters.startDate, 'startDate', 'start')
        : undefined;
    const endDate =
      filters.endDate !== undefined
        ? normalizeIsoDate(filters.endDate, 'endDate', 'end')
        : undefined;

    if (startDate !== undefined && endDate !== undefined && startDate > endDate) {
      throw new ValidationError('startDate cannot be after endDate');
    }

    return this.eventRepository.search({
      ...filters,
      startDate,
      endDate
    });
  }

  updateEvent(id: number, input: UpdateEventData): Event {
    const existing = this.eventRepository.findById(id);
    if (!existing) {
      throw new NotFoundError(`Event ${id} not found`);
    }

    let nextEventCode: string | undefined;
    if (input.eventCode !== undefined) {
      nextEventCode = input.eventCode.trim();
      this.ensureUniqueEventCode(nextEventCode, id);
    }

    const updated = this.eventRepository.update(id, {
      eventCode: nextEventCode,
      name: input.name?.trim(),
      venue: input.venue?.trim(),
      category: input.category?.trim().toLowerCase(),
      dateTime:
        input.dateTime !== undefined
          ? normalizeIsoDate(input.dateTime, 'dateTime')
          : undefined,
      ticketPrice: input.ticketPrice,
      seatsAvailable: input.seatsAvailable
    });

    if (!updated) {
      throw new NotFoundError(`Event ${id} not found`);
    }
    return updated;
  }

  deleteEvent(id: number): void {
    const deleted = this.eventRepository.delete(id);
    if (!deleted) {
      throw new NotFoundError(`Event ${id} not found`);
    }
  }

  addSeats(id: number, seats: number): Event {
    if (!Number.isInteger(seats) || seats < 1) {
      throw new ValidationError('seats must be a whole number of at least 1');
    }

    const updated = this.eventRepository.addSeats(id, seats);
    if (!updated) {
      throw new NotFoundError(`Event ${id} not found`);
    }
    return updated;
  }

  private ensureUniqueEventCode(eventCode: string, excludeEventId?: number): void {
    const collision = this.eventRepository.findByEventCode(eventCode);
    if (collision && collision.id !== excludeEventId) {
      throw new ConflictError(`Event code "${eventCode}" already exists`);
    }
  }
}
