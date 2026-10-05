import type { NoteInput } from "../schemas/note";
import * as noteService from "../services/noteService";
import type { NoteView } from "../services/noteService";
import type { BaseContext, HandlerResult } from "../utils/handler";

export interface CreateNoteContext extends BaseContext {
  userId: string;
  input: NoteInput;
}

export async function createNoteHandler(ctx: CreateNoteContext): Promise<HandlerResult<{ note: NoteView }>> {
  return { data: await noteService.createNote(ctx.userId, ctx.input), statusCode: 201 };
}

export interface AnswerQuestionContext extends BaseContext {
  userId: string;
  noteId: string;
  input: NoteInput;
}

export async function answerQuestionHandler(ctx: AnswerQuestionContext): Promise<HandlerResult<{ note: NoteView }>> {
  return { data: await noteService.answerQuestion(ctx.userId, ctx.noteId, ctx.input), statusCode: 201 };
}

export interface SkipQuestionContext extends BaseContext {
  userId: string;
  noteId: string;
}

export async function skipQuestionHandler(ctx: SkipQuestionContext): Promise<HandlerResult<{ note: NoteView }>> {
  return { data: await noteService.skipQuestion(ctx.userId, ctx.noteId) };
}
