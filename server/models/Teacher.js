const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Teacher = sequelize.define('Teacher', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    allowNull: false
  },
  first_name: {
    type:DataTypes.STRING,
    allowNull: false
  },
  last_name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  subject: {
    type: DataTypes.STRING,
    allowNull: false
  },lunch:{
    type:DataTypes.STRING,
    allowNull:true,
    validate: {
      isIn: [['A','B','C','D']]
    }
  },
  // Where this teacher tutors unless they set a different room for a date
  // (models/RoomOverride.js). Free text: "103", "Library", "Gym B".
  default_room:{
    type:DataTypes.STRING,
    allowNull:true
  },
  google_id:{
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  access_token:{
    type:DataTypes.TEXT,
    allowNull:true
  },
  refresh_token:{
    type:DataTypes.TEXT,
    allowNull:true
  },
  token_expiry:{
    type:DataTypes.DATE,
    allowNull:true
  },
  is_admin:{
    type:DataTypes.BOOLEAN,
    allowNull:false,
    defaultValue:false
  },
  active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  // A tutor (e.g. the school's math tutor) has no classes of their own:
  // other teachers send students to them. Any teacher booking tutoring can
  // pick a tutor instead of themselves (see POST /api/tutoring, tutorId).
  is_tutor: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
});

module.exports = Teacher;
