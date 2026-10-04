import { sequelize } from "..";
import { Resume } from "./resume";
import { StudentProfile } from "./studentProfile";

// bulkCreate skips validators by default; run them so JSON columns are always checked.
sequelize.addHook("beforeBulkCreate", (_instances, options) => {
  options.validate = true;
});

StudentProfile.hasOne(Resume, { foreignKey: "studentId" });
Resume.belongsTo(StudentProfile, { foreignKey: "studentId" });

export { Resume, StudentProfile };
