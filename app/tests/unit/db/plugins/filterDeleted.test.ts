import { sql } from 'kysely';
import { jsonArrayFrom, jsonObjectFrom } from 'kysely/helpers/postgres';

import { compile, offline, offlineWithDeleted } from '#tests/helpers/compile';

// submission is soft deleted and user is not, as listed in softDelete.ts
const LIVE = '"app"."submission"."deleted_at" is null';

describe('FilterDeletedPlugin', () => {
  describe('reads', () => {
    it('hides deleted rows of a soft deleted table', () => {
      expect(compile(offline.selectFrom('submission').selectAll())).toEqual({
        sql: `select * from "app"."submission" where ${LIVE}`,
        parameters: []
      });
    });

    it('leaves a table that is not soft deleted alone', () => {
      expect(compile(offline.selectFrom('user').selectAll()).sql).toBe('select * from "app"."user"');
    });

    it('refers to the table by its alias', () => {
      expect(compile(offline.selectFrom('submission as s').select('s.id')).sql).toBe(
        'select "s"."id" from "app"."submission" as "s" where "s"."deleted_at" is null'
      );
    });

    it('brackets an existing condition, so its or still binds tighter', () => {
      const query = offline
        .selectFrom('submission')
        .select('id')
        .where((eb) => eb.or([eb('city', '=', 'a'), eb('city', '=', 'b')]));

      expect(compile(query)).toEqual({
        sql: `select "id" from "app"."submission" where (("city" = $1 or "city" = $2)) and ${LIVE}`,
        parameters: ['a', 'b']
      });
    });

    it('brackets a raw condition', () => {
      const query = offline
        .selectFrom('submission')
        .selectAll()
        .where(sql<boolean>`city = 'a' or city = 'b'`);

      expect(compile(query).sql).toBe(`select * from "app"."submission" where (city = 'a' or city = 'b') and ${LIVE}`);
    });

    it('filters every table in the from clause', () => {
      expect(compile(offline.selectFrom(['submission', 'user']).select('submission.id')).sql).toBe(
        `select "app"."submission"."id" from "app"."submission", "app"."user" where ${LIVE}`
      );
    });

    it('filters a common table expression', () => {
      const query = offline
        .with('live', (db) => db.selectFrom('submission').select('id'))
        .selectFrom('live')
        .selectAll();

      expect(compile(query).sql).toBe(
        `with "live" as (select "id" from "app"."submission" where ${LIVE}) select * from "live"`
      );
    });
  });

  describe('joins', () => {
    it('filters in the join condition, so a left join keeps the row on the left', () => {
      const query = offline
        .selectFrom('user')
        .leftJoin('submission', 'submission.createdBy', 'user.id')
        .select('user.id');

      expect(compile(query).sql).toBe(
        'select "app"."user"."id" from "app"."user" left join "app"."submission" ' +
          `on ("app"."submission"."created_by" = "app"."user"."id") and ${LIVE}`
      );
    });

    it('brackets a join condition with several parts and refers to the alias', () => {
      const query = offline
        .selectFrom('user')
        .innerJoin('submission as s', (join) => join.onRef('s.createdBy', '=', 'user.id').on('s.city', '=', 'x'))
        .select('user.id');

      expect(compile(query).sql).toBe(
        'select "app"."user"."id" from "app"."user" inner join "app"."submission" as "s" ' +
          'on ("s"."created_by" = "app"."user"."id" and "s"."city" = $1) and "s"."deleted_at" is null'
      );
    });
  });

  describe('subqueries', () => {
    it('filters related rows loaded with jsonArrayFrom', () => {
      const query = offline
        .selectFrom('user')
        .select((eb) => [
          jsonArrayFrom(
            eb.selectFrom('submission').select('submission.id').whereRef('submission.createdBy', '=', 'user.id')
          ).as('submissions')
        ]);

      expect(compile(query).sql).toBe(
        "select (select coalesce(json_agg(agg), '[]') " +
          'from (select "app"."submission"."id" from "app"."submission" ' +
          `where ("app"."submission"."created_by" = "app"."user"."id") and ${LIVE}) as agg) as "submissions" ` +
          'from "app"."user"'
      );
    });

    it('filters a related row loaded with jsonObjectFrom', () => {
      const query = offline
        .selectFrom('user')
        .select((eb) => [
          jsonObjectFrom(
            eb.selectFrom('submission').select('submission.id').whereRef('submission.createdBy', '=', 'user.id')
          ).as('submission')
        ]);

      expect(compile(query).sql).toContain(`where ("app"."submission"."created_by" = "app"."user"."id") and ${LIVE}`);
    });

    it('filters a subquery in a condition', () => {
      const query = offline
        .selectFrom('user')
        .selectAll()
        .where((eb) =>
          eb.exists(
            eb.selectFrom('submission').select('submission.id').whereRef('submission.createdBy', '=', 'user.id')
          )
        );

      expect(compile(query).sql).toBe(
        'select * from "app"."user" where exists (select "app"."submission"."id" from "app"."submission" ' +
          `where ("app"."submission"."created_by" = "app"."user"."id") and ${LIVE})`
      );
    });
  });

  describe('writes', () => {
    it('only updates rows that are not deleted', () => {
      expect(compile(offline.updateTable('submission').set({ city: 'x' }).where('id', '=', '1'))).toEqual({
        sql: `update "app"."submission" set "city" = $1 where ("id" = $2) and ${LIVE}`,
        parameters: ['x', '1']
      });
    });

    it('only deletes rows that are not deleted', () => {
      expect(compile(offline.deleteFrom('submission').where('id', '=', '1')).sql).toBe(
        `delete from "app"."submission" where ("id" = $1) and ${LIVE}`
      );
    });

    it('filters the from clause of an update', () => {
      const query = offline
        .updateTable('user')
        .set({ email: 'x' })
        .from('submission')
        .whereRef('submission.createdBy', '=', 'user.id');

      expect(compile(query).sql).toBe(
        'update "app"."user" set "email" = $1 from "app"."submission" ' +
          `where ("app"."submission"."created_by" = "app"."user"."id") and ${LIVE}`
      );
    });

    it('filters the using clause of a delete', () => {
      const query = offline.deleteFrom('user').using('submission').whereRef('submission.createdBy', '=', 'user.id');

      expect(compile(query).sql).toBe(
        'delete from "app"."user" using "app"."submission" ' +
          `where ("app"."submission"."created_by" = "app"."user"."id") and ${LIVE}`
      );
    });

    it('leaves inserts alone', () => {
      const query = offline
        .insertInto('submission')
        .values({ id: '1', firstName: 'a', email: 'e', province: 'BC', contactMethod: 'email' });

      expect(compile(query).sql).toBe(
        'insert into "app"."submission" ("id", "first_name", "email", "province", "contact_method") ' +
          'values ($1, $2, $3, $4, $5)'
      );
    });
  });

  it('is absent from a client made with includeDeleted', () => {
    expect(compile(offlineWithDeleted.selectFrom('submission').selectAll()).sql).toBe(
      'select * from "app"."submission"'
    );
  });
});
