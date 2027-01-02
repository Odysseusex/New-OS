import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { BAKER_NOTE_ROLES, BAKER_QUESTION_ASK_ROLES } from "@bakery-os/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { BakerQuestionsService } from "./baker-questions.service";
import { AddBakerQuestionPhotoInput, AnswerBakerQuestionInput, CloseBakerQuestionInput, CreateBakerQuestionInput, OpenBakerQuestionsInput, ReaskBakerQuestionInput } from "./baker-questions.dto";

// «Вопросы»: put by «Помощник» (or a manager), answered on the phone (/baker), read and closed.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...BAKER_NOTE_ROLES)
@Controller("baker/questions")
export class BakerQuestionsController {
  constructor(private questions: BakerQuestionsService) {}

  @Get()
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  list(@CurrentUser() user: AuthenticatedUser, @Query("status") status?: string) {
    return this.questions.list(user, status);
  }

  @Get("mine")
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.questions.mine(user);
  }

  @Get("people")
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  people(@CurrentUser() user: AuthenticatedUser) {
    return this.questions.people(user);
  }

  @Post()
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBakerQuestionInput) {
    return this.questions.create(user, dto);
  }

  @Post("open")
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  open(@CurrentUser() user: AuthenticatedUser, @Body() dto: OpenBakerQuestionsInput) {
    return this.questions.open(user, dto.ids);
  }

  @Get(":id")
  one(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.questions.findOne(user, id);
  }

  @Post(":id/photos")
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  addPhoto(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: AddBakerQuestionPhotoInput) {
    return this.questions.addPhoto(user, id, dto);
  }

  // To a signed-in person only: a supplier's paper is not for the open internet.
  @Get(":id/photos/:photoId")
  async photo(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("photoId") photoId: string, @Res() res: Response) {
    const photo = await this.questions.photo(user, id, photoId);
    res.setHeader("Content-Type", photo.mime);
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.send(photo.bytes);
  }

  @Post(":id/answer")
  answer(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: AnswerBakerQuestionInput) {
    return this.questions.answer(user, id, dto);
  }

  @Post(":id/reask")
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  reask(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: ReaskBakerQuestionInput) {
    return this.questions.reask(user, id, dto);
  }

  @Post(":id/close")
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  close(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: CloseBakerQuestionInput) {
    return this.questions.close(user, id, dto);
  }

  @Post(":id/cancel")
  @Roles(...BAKER_QUESTION_ASK_ROLES)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.questions.cancel(user, id);
  }
}
