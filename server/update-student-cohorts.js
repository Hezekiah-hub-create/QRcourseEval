const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const User = require('./models/User');
const Department = require('./models/Department');

const getDeptShortCode = (deptName) => {
  if (!deptName) return 'CS';
  if (deptName.includes('Computer Science')) return 'CS';
  if (deptName.includes('Electrical')) return 'Electrical Eng';
  if (deptName.includes('Mechanical')) return 'Mechanical Eng';
  if (deptName.includes('Civil')) return 'Civil Eng';
  if (deptName.includes('Chemical')) return 'Chemical Eng';
  if (deptName.includes('Agricultural')) return 'Agric Eng';
  if (deptName.includes('Accountancy')) return 'Accountancy';
  if (deptName.includes('Marketing')) return 'Marketing';
  if (deptName.includes('Procurement')) return 'Procurement';
  if (deptName.includes('Information Technology')) return 'IT';
  if (deptName.includes('Hospitality')) return 'Hospitality';
  if (deptName.includes('Laboratory')) return 'Lab Tech';
  if (deptName.includes('Fashion')) return 'Fashion';
  if (deptName.includes('Statistics')) return 'Statistics';
  if (deptName.includes('Secretaryship')) return 'SMS';
  return 'CS';
};

async function updateStudentCohorts() {
  try {
    console.log('Connecting to MongoDB Atlas...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB Connected.');

    const departments = await Department.find();
    const deptMap = {};
    for (const d of departments) {
      deptMap[d._id.toString()] = d.name;
    }

    const students = await User.find({ role: 'student' }).sort({ createdAt: 1, _id: 1 });
    console.log(`Found ${students.length} total students in database.`);

    // Group students by department
    const studentsByDept = {};
    for (const s of students) {
      const deptId = s.department ? s.department.toString() : 'unknown';
      if (!studentsByDept[deptId]) {
        studentsByDept[deptId] = [];
      }
      studentsByDept[deptId].push(s);
    }

    const bulkOps = [];

    for (const [deptId, deptStudents] of Object.entries(studentsByDept)) {
      const deptName = deptMap[deptId] || 'Computer Science';
      const shortCode = getDeptShortCode(deptName);

      deptStudents.forEach((student, index) => {
        const j = index + 1; // 1-indexed within department
        let classGroup, level;

        // Realistic Program Stream (Regular vs Weekend) & Academic Level Distribution
        if (j <= 20) {
          classGroup = `BTech ${shortCode} 400 Regular`;
          level = '400';
        } else if (j <= 30) {
          classGroup = `BTech ${shortCode} 400 Weekend`;
          level = '400';
        } else if (j <= 50) {
          classGroup = `BTech ${shortCode} 300 Regular`;
          level = '300';
        } else if (j <= 60) {
          classGroup = `BTech ${shortCode} 300 Weekend`;
          level = '300';
        } else if (j <= 75) {
          classGroup = `BTech ${shortCode} 200 Regular`;
          level = '200';
        } else if (j <= 85) {
          classGroup = `BTech ${shortCode} 200 Weekend`;
          level = '200';
        } else if (j <= 92) {
          classGroup = `HND ${shortCode} 200 Regular`;
          level = '200';
        } else {
          classGroup = `HND ${shortCode} 200 Weekend`;
          level = '200';
        }

        bulkOps.push({
          updateOne: {
            filter: { _id: student._id },
            update: {
              $set: {
                classGroup: classGroup,
                level: level,
              },
            },
          },
        });
      });
    }

    if (bulkOps.length > 0) {
      console.log(`Updating ${bulkOps.length} students with Regular & Weekend programs...`);
      const result = await User.bulkWrite(bulkOps);
      console.log(`Successfully modified ${result.modifiedCount} student profiles!`);
    }

    // Inspect Sample Computer Science Students (Regular & Weekend)
    const csDept = departments.find((d) => d.name === 'Computer Science');
    if (csDept) {
      const sampleRegular = await User.findOne({
        role: 'student',
        department: csDept._id.toString(),
        classGroup: 'BTech CS 400 Regular',
      }).select('name username email classGroup level');

      const sampleWeekend = await User.findOne({
        role: 'student',
        department: csDept._id.toString(),
        classGroup: 'BTech CS 400 Weekend',
      }).select('name username email classGroup level');

      const sampleRegular300 = await User.findOne({
        role: 'student',
        department: csDept._id.toString(),
        classGroup: 'BTech CS 300 Regular',
      }).select('name username email classGroup level');

      const sampleWeekend300 = await User.findOne({
        role: 'student',
        department: csDept._id.toString(),
        classGroup: 'BTech CS 300 Weekend',
      }).select('name username email classGroup level');

      console.log('\n--- Sample Verified CS Student Accounts in Database ---');
      console.log('CS 400 Regular Student:', JSON.stringify(sampleRegular, null, 2));
      console.log('CS 400 Weekend Student:', JSON.stringify(sampleWeekend, null, 2));
      console.log('CS 300 Regular Student:', JSON.stringify(sampleRegular300, null, 2));
      console.log('CS 300 Weekend Student:', JSON.stringify(sampleWeekend300, null, 2));
    }

    // Program breakdown stats
    const regularCount = await User.countDocuments({ role: 'student', classGroup: /Regular/i });
    const weekendCount = await User.countDocuments({ role: 'student', classGroup: /Weekend/i });
    console.log(`\nProgram Breakdown Across All Departments:`);
    console.log(`  Regular Students: ${regularCount}`);
    console.log(`  Weekend Students: ${weekendCount}`);

    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

updateStudentCohorts();
