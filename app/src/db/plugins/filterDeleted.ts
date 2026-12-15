import {
  AliasNode,
  AndNode,
  BinaryOperationNode,
  ColumnNode,
  IdentifierNode,
  OnNode,
  OperationNodeTransformer,
  OperatorNode,
  ParensNode,
  ReferenceNode,
  TableNode,
  ValueNode,
  WhereNode
} from 'kysely';

import { isSoftDeleteTable } from '#src/db/softDelete';

import type {
  DeleteQueryNode,
  JoinNode,
  KyselyPlugin,
  OperationNode,
  PluginTransformQueryArgs,
  PluginTransformResultArgs,
  QueryId,
  QueryResult,
  RootOperationNode,
  SelectQueryNode,
  UnknownRow,
  UpdateQueryNode
} from 'kysely';

/**
 * Builds the condition that hides a table's soft deleted rows.
 * @param source - A table, or an alias of one, in a from or join clause.
 * @returns The condition, or undefined if the source isn't a soft deleted table.
 */
function notDeleted(source: OperationNode): OperationNode | undefined {
  const table = AliasNode.is(source) ? source.node : source;
  if (!TableNode.is(table) || !isSoftDeleteTable(table.table.identifier.name)) return undefined;

  const reference =
    AliasNode.is(source) && IdentifierNode.is(source.alias) ? TableNode.create(source.alias.name) : table;
  return BinaryOperationNode.create(
    ReferenceNode.create(ColumnNode.create('deletedAt'), reference),
    OperatorNode.create('is'),
    ValueNode.createImmediate(null)
  );
}

// Brackets what is there, as raw SQL can hold an `or`, which binds looser than the `and`
const both = (existing: OperationNode | undefined, condition: OperationNode): OperationNode =>
  existing ? AndNode.create(ParensNode.create(existing), condition) : condition;

function filter<T extends { where?: WhereNode }>(node: T, sources: readonly (OperationNode | undefined)[]): T {
  const conditions = sources.flatMap((source) => (source && notDeleted(source)) ?? []);
  if (conditions.length === 0) return node;

  return { ...node, where: WhereNode.create(conditions.reduce<OperationNode | undefined>(both, node.where?.where)!) };
}

/**
 * Adds the condition wherever a query reads or changes a soft deleted table. Subqueries are nodes of the same tree, so
 * this reaches relations and filters through them at every level.
 */
class FilterDeletedTransformer extends OperationNodeTransformer {
  protected override transformSelectQuery(node: SelectQueryNode, queryId?: QueryId): SelectQueryNode {
    const query = super.transformSelectQuery(node, queryId);
    return filter(query, query.from?.froms ?? []);
  }

  protected override transformUpdateQuery(node: UpdateQueryNode, queryId?: QueryId): UpdateQueryNode {
    const query = super.transformUpdateQuery(node, queryId);
    return filter(query, [query.table, ...(query.from?.froms ?? [])]);
  }

  protected override transformDeleteQuery(node: DeleteQueryNode, queryId?: QueryId): DeleteQueryNode {
    const query = super.transformDeleteQuery(node, queryId);
    return filter(query, [...query.from.froms, ...(query.using?.tables ?? [])]);
  }

  // In the join's own condition, so a left join to a deleted row still returns the row on the left.
  protected override transformJoin(node: JoinNode, queryId?: QueryId): JoinNode {
    const join = super.transformJoin(node, queryId);
    const condition = notDeleted(join.table);
    if (!condition) return join;

    return { ...join, on: OnNode.create(both(join.on?.on, condition)) };
  }
}

/**
 * Hides the soft deleted rows of the tables in softDelete.ts from every query except inserts and raw SQL.
 * It must run before CamelCasePlugin, as it compares the table names that Kysely types.
 */
export class FilterDeletedPlugin implements KyselyPlugin {
  private readonly transformer = new FilterDeletedTransformer();

  /**
   * Adds the filter to a query.
   * @param args - The query.
   * @returns The filtered query.
   */
  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    return this.transformer.transformNode(args.node, args.queryId);
  }

  /**
   * Leaves results as they are.
   * @param args - The result.
   * @returns The same result.
   */
  async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return args.result;
  }
}
