const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');
const Teacher = require('./Teacher');

// Where a teacher is tutoring on one date when it isn't their default room
// (Teacher.default_room). A teacher is in one place at a time, so an override
// covers every lunch block they tutor that day. One row per teacher per date;
// with no row, the default room applies.
const RoomOverride = sequelize.define('RoomOverride', {
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  room: {
    type: DataTypes.STRING,
    allowNull: false
  }
}, {
  indexes: [{ unique: true, fields: ['TeacherId', 'date'] }]
});

RoomOverride.belongsTo(Teacher, { foreignKey: { allowNull: false } });

module.exports = RoomOverride;
