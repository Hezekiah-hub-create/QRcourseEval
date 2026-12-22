const fs = require('fs');
const path = require('path');

const tabsDir = path.join(__dirname, 'mobile-app/app/(tabs)');
const files = [
  'notifications.tsx', 'feedback.tsx', 'counseling.tsx', 
  'submit.tsx', 'profile.tsx', 'index.tsx'
];

const headerStyleReplace = `backgroundColor: C.primary, paddingHorizontal: 20, paddingTop: 60, paddingBottom: 36, overflow: 'hidden', borderBottomLeftRadius: 24, borderBottomRightRadius: 24`;
const circle1Replace = `position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.06)', top: -70, right: -50`;
const circle2Replace = `position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.05)', bottom: -40, left: -20`;

files.forEach(file => {
  const filePath = path.join(tabsDir, file);
  if (fs.existsSync(filePath)) {
    let content = fs.readFileSync(filePath, 'utf8');

    // For files using `header:` (notifications, feedback, counseling, submit, index)
    // and `hero:` (profile)
    content = content.replace(/header: \{[\s\S]*?\},/g, `header: { ${headerStyleReplace} },`);
    content = content.replace(/headerCircle1: \{[\s\S]*?\},/g, `headerCircle1: { ${circle1Replace} },`);
    content = content.replace(/headerCircle2: \{[\s\S]*?\},/g, `headerCircle2: { ${circle2Replace} },`);

    // Profile uses hero instead of header
    content = content.replace(/hero: \{[\s\S]*?borderBottomRightRadius: \d+ \},/g, `hero: { ${headerStyleReplace}, alignItems: 'center' },`);
    content = content.replace(/heroCircle1: \{[\s\S]*?\},/g, `heroCircle1: { ${circle1Replace} },`);
    content = content.replace(/heroCircle2: \{[\s\S]*?\},/g, `heroCircle2: { ${circle2Replace} },`);

    // Handle multiline matches that the first regex might miss if formatting differs
    if(file === 'counseling.tsx' || file === 'submit.tsx') {
      content = content.replace(/header: \{\s*backgroundColor: C\.primary,[\s\S]*?borderBottomRightRadius: \d+,\s*\}/g, `header: {\n    ${headerStyleReplace}\n  }`);
      content = content.replace(/headerCircle1: \{\s*position: 'absolute',[\s\S]*?right: -\d+,\s*\}/g, `headerCircle1: {\n    ${circle1Replace}\n  }`);
      content = content.replace(/headerCircle2: \{\s*position: 'absolute',[\s\S]*?left: \d+,\s*\}/g, `headerCircle2: {\n    ${circle2Replace}\n  }`);
    }

    fs.writeFileSync(filePath, content);
    console.log(`Updated ${file}`);
  }
});

// Update login.tsx
const loginPath = path.join(__dirname, 'mobile-app/app/login.tsx');
if (fs.existsSync(loginPath)) {
  let content = fs.readFileSync(loginPath, 'utf8');
  content = content.replace(/hero: \{\s*backgroundColor: C\.primary,[\s\S]*?borderBottomLeftRadius: 50,\s*\}/g, `hero: {\n    ${headerStyleReplace},\n    position: 'relative'\n  }`);
  content = content.replace(/heroCircle1: \{\s*position: 'absolute',[\s\S]*?right: -40,\s*\}/g, `heroCircle1: {\n    ${circle1Replace}\n  }`);
  content = content.replace(/heroCircle2: \{\s*position: 'absolute',[\s\S]*?left: -20,\s*\}/g, `heroCircle2: {\n    ${circle2Replace}\n  }`);
  fs.writeFileSync(loginPath, content);
  console.log(`Updated login.tsx`);
}
