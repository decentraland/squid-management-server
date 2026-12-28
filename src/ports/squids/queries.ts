import { Client } from 'pg'
import { SQL, SQLStatement } from 'sql-template-strings'
import { getProjectNameFromService } from './utils'

const client = new Client()

export function escapeLiteral(value: string): string {
  return client.escapeLiteral(value) // Escapes a string safely for use in PostgreSQL
}

export function escapeIdentifier(value: string): string {
  return client.escapeIdentifier(value) // Escapes an identifier (e.g., table names)
}

/**
 * Generates a SQL query to promote a new schema to be the active one for a given service.
 *
 * @param serviceName - The name of the service (e.g., 'squid-marketplace' or 'squid-trades')
 * @param schemaName - The target schema name that will be used (e.g., 'squid_marketplace' or 'squid_trades')
 * @param project - The project name as stored in the squids table
 *
 * This function:
 * 1. Gets the new schema name and its database user from indexers table
 * 2. Gets the old schema name from squids table
 * 3. Renames the current active schema to a backup name
 * 4. Renames the new schema to be the active one
 * 5. Updates the search paths for both the new and old database users
 * 6. Updates the squids table to reflect the new active schema
 */
export const getPromoteQuery = (serviceName: string, schemaName: string, project: string): SQLStatement => {
  const safeServiceName = escapeLiteral(serviceName)
  const safeProjectName = escapeLiteral(project)
  const safeSchemaName = escapeLiteral(schemaName)

  return SQL`
      DO $$
      DECLARE
          old_schema_name TEXT;
          new_schema_name TEXT;
          writer_user TEXT;
          old_user TEXT;
      BEGIN
        -- Fetch the new schema name and database user from the indexers table
        SELECT schema, db_user INTO new_schema_name, writer_user 
        FROM public.indexers 
        WHERE service = `
    .append(safeServiceName)
    .append(
      SQL` 
        ORDER BY created_at DESC LIMIT 1;
        
        -- Fetch the old schema name from the squids table
        SELECT schema INTO old_schema_name 
        FROM squids 
        WHERE name = `
        .append(safeProjectName)
        .append(
          SQL`;
        
        -- Rename the old schema
        EXECUTE format('ALTER SCHEMA %I RENAME TO %I', `
            .append(safeSchemaName)
            .append(
              SQL`, old_schema_name);
        
        -- Rename the new schema to the desired name
        EXECUTE format('ALTER SCHEMA %I RENAME TO %I', new_schema_name, `
                .append(safeSchemaName)
                .append(
                  SQL`);
        
        -- Update the search path for the user
        EXECUTE format('ALTER USER %I SET search_path TO %I', writer_user, `
                    .append(safeSchemaName)
                    .append(
                      SQL`);
        
        SELECT db_user INTO old_user 
        FROM public.indexers 
        WHERE schema = old_schema_name 
        ORDER BY created_at DESC LIMIT 1;

        -- Update the search path for old user to use the old_schema
        EXECUTE format('ALTER USER %I SET search_path TO %I', old_user, old_schema_name);

        -- Update the schema in the squids table
        UPDATE squids 
        SET schema = new_schema_name WHERE name = `.append(safeProjectName).append(SQL`;
      END $$;
  `)
                    )
                )
            )
        )
    )
}

export const getSchemaByServiceNameQuery = (serviceName: string): SQLStatement => {
  return SQL`
      SELECT schema
      FROM public.indexers
      WHERE service = ${serviceName}
      ORDER BY created_at DESC 
      LIMIT 1;
  `
}

export const getActiveSchemaQuery = (serviceName: string): SQLStatement => {
  const projectName = getProjectNameFromService(serviceName)

  return SQL`
      SELECT schema
      FROM public.squids
      WHERE name = ${projectName};
  `
}

/**
 * For a given project, returns the canonical promoted schema (squids.schema).
 * Same as getActiveSchemaQuery but parameterized by project name directly.
 */
export const getActiveSchemaByProjectQuery = (project: string): SQLStatement => {
  return SQL`
      SELECT schema
      FROM public.squids
      WHERE name = ${project};
  `
}

/**
 * For a given project + slot (a/b), returns the latest indexers row per service
 * matching the prefix `<project>-squid-server-<slot>-`. Each row is one ECS service
 * currently associated with that slot (blue/green can have multiple side-by-side).
 *
 * The slot is interpolated into a LIKE pattern, so we restrict it to a safe charset
 * upstream in the component.
 */
export const getLatestSlotServicesQuery = (project: string, slot: string): SQLStatement => {
  const prefix = `${project}-squid-server-${slot}-`
  return SQL`
      SELECT DISTINCT ON (service) service, schema
      FROM public.indexers
      WHERE service LIKE ${prefix + '%'}
      ORDER BY service, created_at DESC;
  `
}
