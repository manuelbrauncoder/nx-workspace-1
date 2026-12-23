import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { ApiBase } from '@core/http/api-base';
import { map, Observable } from 'rxjs';
import { PreviewImage, previewImage } from '../preview-image';
import { GroupAnswer, GroupInvitation } from './group-invitation';
import { GroupInvitationDtoMapper } from './group-invitation-dto.mapper';
import { GroupAnswerResponseDto, GroupInvitationResponseDto } from './group-invitation.dto';

/**
 * Talks to the shared link of a guest group. Public, as the personal page of a guest. An
 * unknown, renewed or turned-off link is a 404. Hands out models, never DTOs.
 */
@Service()
export class GroupInvitationsApi extends ApiBase {
  private readonly _http = inject(HttpClient);
  private readonly _mapper = inject(GroupInvitationDtoMapper);

  getByToken(token: string): Observable<GroupInvitation> {
    return this._http
      .get<GroupInvitationResponseDto>(this._url(token))
      .pipe(map((response) => this._mapper.toModel(response.invitation)));
  }

  /**
   * Creates a guest with this answer, a new one with every call, and gives the token of their
   * personal link. A 409 once answers are closed or the group or the event is full.
   */
  answer(token: string, answer: GroupAnswer): Observable<string> {
    return this._http
      .post<GroupAnswerResponseDto>(this._url(token), this._mapper.toAnswerDto(answer))
      .pipe(map((response) => response.guest.token));
  }

  /** Address of an image of the event, for an `<img>`. */
  imageUrl(token: string, imageId: string): string {
    return `${this._url(token)}/images/${encodeURIComponent(imageId)}`;
  }

  /** Preview image of the shared link, cut from the cover. Only there while the event has one. */
  previewImage(token: string): PreviewImage {
    return previewImage(`${this._url(token)}/preview`);
  }

  /** Address of the event as a calendar file (`.ics`), for a link. */
  calendarUrl(token: string): string {
    return `${this._url(token)}/calendar`;
  }

  private _url(token: string): string {
    return this.url(`/group-invitations/${encodeURIComponent(token)}`);
  }
}
