import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const reps = sqliteTable('reps',{id:text('id').primaryKey(),name:text('name').notNull(),company:text('company').notNull(),phone:text('phone').notNull()});
export const orders = sqliteTable('orders',{id:text('id').primaryKey(),patient:text('patient').notNull(),phone:text('phone').notNull(),medication:text('medication').notNull(),preparation:text('preparation').notNull(),note:text('note'),brand:text('brand'),created:integer('created').notNull(),rep:text('rep').references(()=>reps.id)});
export const sessions = sqliteTable('sessions',{id:text('id').primaryKey(),expires:integer('expires').notNull()});
