import { Injectable } from '@nestjs/common';
import { defaultMessage, placeholders } from '#modules/schedule/model/schedule.js';

/** The placeholders the editor offers and the starting text for a newly added group. */
@Injectable()
export class GetSettingsService {
  execute() {
    return { placeholders, defaultMessage };
  }
}
