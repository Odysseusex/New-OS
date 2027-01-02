import { ArgumentMetadata, ValidationPipe } from "@nestjs/common";
import { BAKER_QUESTION_ASK_ROLES, BakerQuestionStatus, LocationType, Role } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { AuthenticatedUser } from "../auth/auth.types";
import { ROLES_KEY } from "../common/decorators/roles.decorator";
import { pathAllowedForRole } from "../common/role-scope";
import { BakerQuestionsController } from "./baker-questions.controller";
import { AddBakerQuestionPhotoInput, AnswerBakerQuestionInput, CreateBakerQuestionInput } from "./baker-questions.dto";
import { BakerQuestionsService } from "./baker-questions.service";
import { StaffPushService } from "./staff-push.service";

// «Вопросы»: «Помощник» puts them with photos, a person in the workshop answers on the phone, the answers are
// read and the question is closed. An answer is always a person's, and one changed meanwhile is never lost.

const prisma = new PrismaService();
const rung: { users: string[]; title: string }[] = [];
const push = { send: async (_org: string, users: string[], m: { title: string }) => (rung.push({ users, title: m.title }), 1) } as unknown as StaffPushService;
const questions = new BakerQuestionsService(prisma, push);
const photo = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1500, 7)]).toString("base64")}`;
const PAID = ["Да, с Kaspi", "Да, наличными", "Нет, ещё не платили (в долг)"];

let org: IsolatedOrg;
let saltanat: AuthenticatedUser;
let gulzhamal: AuthenticatedUser;
let assistant: AuthenticatedUser;
let manager: AuthenticatedUser;

const person = async (name: string, role: Role, locationId: string | null): Promise<AuthenticatedUser> => {
  const row = await prisma.user.create({
    data: { organizationId: org.organizationId, fullName: name, email: `${role}-${Math.random().toString(36).slice(2)}@iso.test`, passwordHash: "x", role, locationId },
  });
  return { id: row.id, email: row.email, fullName: name, role, title: null, organizationId: org.organizationId, regionId: null, locationId };
};
const waitForRings = async (n: number) => {
  for (let i = 0; i < 100 && rung.length < n; i += 1) await new Promise((r) => setTimeout(r, 20));
};
const draft = (key: string, assigneeIds?: string[]) =>
  questions.create(assistant, {
    clientId: key,
    title: "Накладная от 22 декабря",
    parts: [{ text: "Грецкий орех 15 кг. Верно?", options: ["Да, верно"] }, { text: "У кого купили?", hint: "Имя или магазин" }, { text: "100 000 ₸ заплатили?", options: PAID }],
    assigneeIds,
  });

beforeAll(async () => {
  await prisma.$connect();
  org = await createIsolatedOrg(prisma, "baker-questions");
  const workshop = await prisma.location.create({ data: { organizationId: org.organizationId, name: "Производство", type: LocationType.BAKERY_PRODUCTION, city: "Тест", address: "—" } });
  saltanat = await person("Салтанат", Role.PRODUCTION_STAFF, workshop.id);
  gulzhamal = await person("Гүлжамал", Role.PRODUCTION_STAFF, workshop.id);
  assistant = await person("Помощник", Role.ASSISTANT, null);
  manager = await person("Управляющая", Role.ADMIN, null);
});

afterAll(async () => {
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

let id: string;

it("is a draft nobody sees until it is opened, and the same request twice is one question", async () => {
  const q = await draft("question-7", [saltanat.id]);
  id = q.id;
  expect((await draft("question-7", [saltanat.id])).id).toBe(id);
  await questions.addPhoto(assistant, id, { dataUrl: photo, width: 1200, height: 900, caption: "22 декабря", marks: [{ label: "А", x: 0.1, y: 0.4, w: 0.8, h: 0.5 }] });
  await expect(questions.addPhoto(assistant, id, { dataUrl: photo, width: 1, height: 1, marks: [{ x: 0.5, y: 0, w: 0.9, h: 0.1 }] })).rejects.toThrow("Рамка");
  expect((await questions.mine(saltanat)).open).toEqual([]);
  await expect(questions.findOne(saltanat, id)).rejects.toThrow("не найден");
});

it("opens several at once with one ring per person, and only to whom they are put", async () => {
  const everyone = await draft("question-8");
  await questions.open(assistant, [id, everyone.id]);
  await waitForRings(2);
  expect(rung.map((r) => [r.users[0], r.title]).sort()).toEqual([[saltanat.id, "Нужен ваш ответ: 2 вопроса"], [gulzhamal.id, "Нужен ваш ответ: 1 вопрос"]].sort());
  expect((await questions.mine(saltanat)).open.map((q) => q.number)).toEqual([1, 2]);
  expect((await questions.mine(gulzhamal)).open.map((q) => q.number)).toEqual([2]);
  await expect(questions.findOne(gulzhamal, id)).rejects.toThrow("не найден");
  const [q] = (await questions.mine(saltanat)).open;
  expect(q.photos[0]).toMatchObject({ caption: "22 декабря", ratio: 1200 / 900, marks: [{ label: "А", x: 0.1, y: 0.4, w: 0.8, h: 0.5 }] });
  expect((await questions.photo(saltanat, id, q.photos[0].id)).mime).toBe("image/jpeg");
  await expect(questions.addPhoto(assistant, id, { dataUrl: photo, width: 1, height: 1 })).rejects.toThrow("уже задан");
});

it("takes an option, own words or «Не знаю» for every part, never from «Помощник»", async () => {
  await expect(questions.answer(saltanat, id, { answers: [{ option: 0 }] })).rejects.toThrow("каждый пункт");
  await expect(questions.answer(saltanat, id, { answers: [{ option: 0 }, { text: "  " }, { option: 0 }] })).rejects.toThrow("пункт Б");
  await expect(questions.answer(saltanat, id, { answers: [{ option: 5 }, { text: "Марат" }, { option: 0 }] })).rejects.toThrow("варианта");
  await expect(questions.answer(assistant, id, { answers: [{ option: 0 }, { text: "Марат" }, { option: 0 }] })).rejects.toThrow("не вам");
  const q = await questions.answer(saltanat, id, { answers: [{ option: 0 }, { text: " Марат с базара " }, { dontKnow: true }] });
  expect(q).toMatchObject({ status: BakerQuestionStatus.ANSWERED, answeredByName: "Салтанат", answerTexts: ["Да, верно", "Марат с базара", "Не знаю"] });
  expect((await questions.list(assistant, "ANSWERED")).map((r) => r.id)).toEqual([id]);
});

it("asks once more keeping what was said, and refuses to close an answer changed since it was read", async () => {
  const again = await questions.reask(assistant, id, { followUp: "Кто точно знает, заплатили ли?", assigneeIds: [gulzhamal.id] });
  expect(again).toMatchObject({ status: BakerQuestionStatus.OPEN, answers: null, earlier: [{ answeredByName: "Салтанат", answerTexts: ["Да, верно", "Марат с базара", "Не знаю"] }] });
  const read = await questions.answer(gulzhamal, id, { answers: [{ option: 0 }, { text: "Марат" }, { option: 2 }] });
  await new Promise((r) => setTimeout(r, 5));
  const changed = await questions.answer(gulzhamal, id, { answers: [{ option: 0 }, { text: "Марат" }, { option: 1 }] });
  await expect(questions.close(assistant, id, { answeredAt: read.answeredAt! })).rejects.toThrow("изменили");
  const closed = await questions.close(assistant, id, { answeredAt: changed.answeredAt!, note: "Занесли: заказ № 7" });
  expect(closed).toMatchObject({ status: BakerQuestionStatus.CLOSED, closeNote: "Занесли: заказ № 7", answerable: false });
  await expect(questions.answer(gulzhamal, id, { answers: [{ option: 0 }, { text: "Марат" }, { option: 0 }] })).rejects.toThrow("разобран");
  expect((await questions.mine(gulzhamal)).answered.map((q) => q.id)).toContain(id);
});

it("a question no longer needed is cancelled and leaves the phones", async () => {
  const [second] = (await questions.mine(gulzhamal)).open;
  await questions.cancel(manager, second.id);
  expect((await questions.mine(gulzhamal)).open).toEqual([]);
});

it("the request shapes survive the server's whitelist, and the roles stand on the routes", async () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });
  const through = (metatype: ArgumentMetadata["metatype"], value: unknown) => pipe.transform(value, { type: "body", metatype });
  const create = { clientId: "question-9", title: "т", comment: "к", parts: [{ text: "п", options: ["а"], hint: "х" }], assigneeIds: ["x"] };
  expect(await through(CreateBakerQuestionInput, create)).toEqual(create);
  const shot = { dataUrl: photo, caption: "п", width: 10, height: 10, marks: [{ label: "А", x: 0, y: 0, w: 1, h: 1 }] };
  expect(await through(AddBakerQuestionPhotoInput, shot)).toEqual(shot);
  const answer = { answers: [{ option: 1, dontKnow: false, text: null }] };
  expect(await through(AnswerBakerQuestionInput, answer)).toEqual(answer);
  for (const route of ["list", "create", "open", "addPhoto", "reask", "close", "cancel"] as const) {
    expect(Reflect.getMetadata(ROLES_KEY, BakerQuestionsController.prototype[route])).toEqual(BAKER_QUESTION_ASK_ROLES);
  }
  expect(pathAllowedForRole(Role.ASSISTANT, "/api/baker/questions/open", "POST")).toBe(true);
  expect(pathAllowedForRole(Role.DISPATCHER, "/api/baker/questions")).toBe(false);
});
