import { ConflictError, NotFoundError, ValidationError } from '../domain/errors.js';
import type { Event, EventSearchFilters } from '../domain/types.js';
import type {
  CreateEventData,
  IEventRepository,
  UpdateEventData
} from '../repositories/eventRepository.js';

function normalizeIsoDate(value: string, fieldName: string): string {
  const parsed = new Date(value);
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
    const existing = this.eventRepository.findByEventCode(eventCode);
    if (existing) {
      throw new ConflictError(`Event code "${eventCode}" already exists`);
    }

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
        ? normalizeIsoDate(filters.startDate, 'startDate')
        : undefined;
    const endDate =
      filters.endDate !== undefined
        ? normalizeIsoDate(filters.endDate, 'endDate')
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
      const collision = this.eventRepository.findByEventCode(nextEventCode);
      if (collision && collision.id !== id) {
        throw new ConflictError(`Event code "${nextEventCode}" already exists`);
      }
    }

    const updated = this.eventRepository.update(id, {
      eventCode: nextEventCode,
      name: input.name !== undefined ? input.name.trim() : undefined,
      venue: input.venue !== undefined ? input.venue.trim() : undefined,
      category: input.category !== undefined ? input.category.trim().toLowerCase() : undefined,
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
}
