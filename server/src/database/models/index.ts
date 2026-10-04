import { sequelize } from "..";
import { JobMatch } from "./jobMatch";
import { Note } from "./note";
import { Resume } from "./resume";
import { ResumeAnalysis } from "./resumeAnalysis";
import { StudentProfile } from "./studentProfile";
import { Suggestion } from "./suggestion";

// bulkCreate skips validators by default; run them so JSON columns are always checked.
sequelize.addHook("beforeBulkCreate", (_instances, options) => {
  options.validate = true;
});

StudentProfile.hasOne(Resume, { foreignKey: "studentId" });
Resume.belongsTo(StudentProfile, { foreignKey: "studentId" });

Resume.hasMany(Note, { foreignKey: "resumeId" });
Note.belongsTo(Resume, { foreignKey: "resumeId" });
Note.hasOne(Note, { as: "answer", foreignKey: "parentNoteId" });
Note.belongsTo(Note, { as: "parent", foreignKey: "parentNoteId" });

Note.hasMany(Suggestion, { foreignKey: "noteId" });
Suggestion.belongsTo(Note, { foreignKey: "noteId" });

Resume.hasMany(JobMatch, { foreignKey: "resumeId" });
JobMatch.belongsTo(Resume, { foreignKey: "resumeId" });
JobMatch.hasMany(ResumeAnalysis, { foreignKey: "jobMatchId" });
ResumeAnalysis.belongsTo(JobMatch, { foreignKey: "jobMatchId" });

export { JobMatch, Note, Resume, ResumeAnalysis, StudentProfile, Suggestion };
