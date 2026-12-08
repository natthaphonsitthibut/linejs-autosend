import { Injectable } from '@nestjs/common';
import { GroupsUnavailable } from '#modules/line/model/line.errors.js';
import { LineGateway } from '#modules/line/port/line-gateway.port.js';

/** The groups the owner's account is in, to pick targets from. */
@Injectable()
export class ListLineGroupsService {
  constructor(private readonly line: LineGateway) {}
  async execute() {
    try {
      return await this.line.groups();
    } catch {
      throw new GroupsUnavailable();
    }
  }
}
