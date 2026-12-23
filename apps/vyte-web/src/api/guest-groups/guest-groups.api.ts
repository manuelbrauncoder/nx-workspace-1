import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { ApiBase } from '@core/http/api-base';
import { map, Observable } from 'rxjs';
import { GuestGroup, GuestGroupDraft } from './guest-group';
import { GuestGroupDtoMapper } from './guest-group-dto.mapper';
import { GuestGroupResponseDto, GuestGroupsResponseDto } from './guest-group.dto';

/**
 * Talks to the guest groups of an event and hands out models, never DTOs. For members of the
 * event only. A past event refuses changes with a 409, except turning a link off.
 */
@Service()
export class GuestGroupsApi extends ApiBase {
  private readonly _http = inject(HttpClient);
  private readonly _mapper = inject(GuestGroupDtoMapper);

  /** The groups of an event, oldest first. */
  getAll(eventId: string): Observable<GuestGroup[]> {
    return this._http
      .get<GuestGroupsResponseDto>(this._url(eventId))
      .pipe(map((response) => this._mapper.toModels(response.groups)));
  }

  /** A new group has a link at once. */
  create(eventId: string, draft: GuestGroupDraft): Observable<GuestGroup> {
    return this._http
      .post<GuestGroupResponseDto>(this._url(eventId), this._mapper.toDraftDto(draft))
      .pipe(map((response) => this._mapper.toModel(response.group)));
  }

  update(eventId: string, groupId: string, draft: GuestGroupDraft): Observable<GuestGroup> {
    return this._http
      .patch<GuestGroupResponseDto>(this._urlFor(eventId, groupId), this._mapper.toDraftDto(draft))
      .pipe(map((response) => this._mapper.toModel(response.group)));
  }

  /** The guests of the group and their answers stay, without a group. */
  delete(eventId: string, groupId: string): Observable<void> {
    return this._http.delete<void>(this._urlFor(eventId, groupId));
  }

  /** Gives the group a new link, the old one stops working. Also turns a link on again. */
  renewToken(eventId: string, groupId: string): Observable<GuestGroup> {
    return this._http
      .post<GuestGroupResponseDto>(`${this._urlFor(eventId, groupId)}/token`, null)
      .pipe(map((response) => this._mapper.toModel(response.group)));
  }

  /** Turns the link off, also after the event. */
  deleteToken(eventId: string, groupId: string): Observable<GuestGroup> {
    return this._http
      .delete<GuestGroupResponseDto>(`${this._urlFor(eventId, groupId)}/token`)
      .pipe(map((response) => this._mapper.toModel(response.group)));
  }

  private _url(eventId: string): string {
    return this.url(`/events/${encodeURIComponent(eventId)}/guest-groups`);
  }

  private _urlFor(eventId: string, groupId: string): string {
    return `${this._url(eventId)}/${encodeURIComponent(groupId)}`;
  }
}
