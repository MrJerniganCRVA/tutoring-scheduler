const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

// Additive-only schema changes, applied on every startup.
//
// sequelize.sync() (no options) creates tables that don't exist yet - such as
// RoomOverrides - but never adds a column to a table that already exists. Each
// step here adds one missing column and does nothing if it's already there, so
// it is safe to run against production on every boot. Nothing here alters,
// drops or rewrites an existing column or row.
//
// Prefer this over RUN_MIGRATION (sync({ alter: true })), which rewrites every
// column of every table to match the models.
const ADDED_COLUMNS = [
  { table: 'Teachers', column: 'default_room', definition: { type: DataTypes.STRING, allowNull: true } },
  { table: 'Teachers', column: 'is_tutor', definition: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false } },
  { table: 'TutoringRequests', column: 'SentById', definition: { type: DataTypes.INTEGER, allowNull: true } }
];

async function applySchemaUpgrades() {
  const queryInterface = sequelize.getQueryInterface();
  for (const { table, column, definition } of ADDED_COLUMNS) {
    const existing = await queryInterface.describeTable(table);
    if (existing[column]) continue;
    await queryInterface.addColumn(table, column, definition);
    console.log(`Schema upgrade: added ${table}.${column}`);
  }
}

module.exports = { applySchemaUpgrades };
