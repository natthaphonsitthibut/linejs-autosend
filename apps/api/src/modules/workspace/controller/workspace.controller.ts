import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Req } from '@nestjs/common';
import { type WorkspaceName, workspaceNamePipe } from '#modules/workspace/dto/workspace.request.js';
import { CreateWorkspaceService } from '#modules/workspace/service/create-workspace.service.js';
import { DeleteWorkspaceService } from '#modules/workspace/service/delete-workspace.service.js';
import { GetWorkspaceService } from '#modules/workspace/service/get-workspace.service.js';
import { ListWorkspacesService } from '#modules/workspace/service/list-workspaces.service.js';
import { RenameWorkspaceService } from '#modules/workspace/service/rename-workspace.service.js';
import { RestoreWorkspaceService } from '#modules/workspace/service/restore-workspace.service.js';
import { MinRole, type TeamRequest } from './workspace.guard.js';
import { userOf } from './user-of.js';

@Controller('api')
export class WorkspaceController {
  constructor(
    private readonly listWorkspaces: ListWorkspacesService,
    private readonly createWorkspace: CreateWorkspaceService,
    private readonly getWorkspace: GetWorkspaceService,
    private readonly renameWorkspace: RenameWorkspaceService,
    private readonly deleteWorkspace: DeleteWorkspaceService,
    private readonly restoreWorkspace: RestoreWorkspaceService,
  ) {}
  @Get('workspaces') list(@Req() req: TeamRequest) {
    return this.listWorkspaces.execute(userOf(req).id);
  }
  @Post('workspaces') create(@Req() req: TeamRequest, @Body(workspaceNamePipe) body: WorkspaceName) {
    return this.createWorkspace.execute(userOf(req).id, body.name);
  }
  /** Not under /api/w/:id: a deleted team is out of reach there. The service checks it is the owner's. */
  @HttpCode(204) @Post('workspaces/:id/restore') async restore(
    @Req() req: TeamRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    await this.restoreWorkspace.execute(userOf(req).id, id);
  }
  @Get('w/:workspaceId') get(@Req() req: TeamRequest, @Param('workspaceId', ParseIntPipe) id: number) {
    return this.getWorkspace.execute(userOf(req).id, id);
  }
  @MinRole('owner') @Put('w/:workspaceId') rename(
    @Param('workspaceId', ParseIntPipe) id: number,
    @Body(workspaceNamePipe) body: WorkspaceName,
  ) {
    return this.renameWorkspace.execute(id, body.name);
  }
  @MinRole('owner') @HttpCode(204) @Delete('w/:workspaceId') async remove(
    @Param('workspaceId', ParseIntPipe) id: number,
  ) {
    await this.deleteWorkspace.execute(id);
  }
}
