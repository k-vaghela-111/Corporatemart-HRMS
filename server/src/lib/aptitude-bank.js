"use strict";

/**
 * 30-question Aptitude & Role-Readiness MCQ Bank per department group.
 * Questions are intentionally clear, practical, and easy-to-moderate difficulty.
 * Every exam attempt randomly picks 10 questions from the 30-question pool.
 * Passing score: 6 out of 10 (>= 60%).
 */

const CORE_QUESTIONS = [
    {
        id: "core-01",
        category: "Numerical Ability",
        question: "If a product costs Rs. 1,000 and is sold at a 20% discount, what is the final selling price?",
        options: ["Rs. 750", "Rs. 800", "Rs. 820", "Rs. 900"],
        correctIndex: 1,
    },
    {
        id: "core-02",
        category: "Numerical Ability",
        question: "What is 15% of 400?",
        options: ["45", "50", "60", "75"],
        correctIndex: 2,
    },
    {
        id: "core-03",
        category: "Logical Reasoning",
        question: "Find the next number in the series: 5, 10, 15, 20, ___",
        options: ["22", "24", "25", "30"],
        correctIndex: 2,
    },
    {
        id: "core-04",
        category: "Logical Reasoning",
        question: "If all Mondays are working days and today is Monday, which statement must be true?",
        options: ["Today is a holiday", "Today is a working day", "Tomorrow is Sunday", "Yesterday was Friday"],
        correctIndex: 1,
    },
    {
        id: "core-05",
        category: "Communication",
        question: "What is the most professional way to start an official email to a client?",
        options: ["Hey bro,", "Dear [Client Name],", "Yo,", "Listen,"],
        correctIndex: 1,
    },
    {
        id: "core-06",
        category: "Workplace Ethics",
        question: "If you realize you will be 15 minutes late to an important meeting, what should you do?",
        options: ["Say nothing and join quietly later", "Inform the organizer in advance", "Skip the meeting completely", "Blame traffic after the meeting"],
        correctIndex: 1,
    },
    {
        id: "core-07",
        category: "Numerical Ability",
        question: "A team completes 12 tasks in 4 hours. At the same rate, how many tasks can they complete in 1 hour?",
        options: ["2", "3", "4", "6"],
        correctIndex: 1,
    },
    {
        id: "core-08",
        category: "Logical Reasoning",
        question: "Which word does NOT belong with the others?",
        options: ["Laptop", "Printer", "Keyboard", "Banana"],
        correctIndex: 3,
    },
    {
        id: "core-09",
        category: "Time Management",
        question: "You have three urgent tasks due today. What is the best first step?",
        options: ["Do the easiest one first and ignore the rest", "Prioritize by deadline and business impact", "Ask someone else to do all three", "Wait until evening to start"],
        correctIndex: 1,
    },
    {
        id: "core-10",
        category: "Communication",
        question: "When a client or colleague asks a question you do not know the answer to, what is best?",
        options: ["Guess an answer quickly", "Say you will verify and get back with accurate details", "Ignore the message", "Change the topic"],
        correctIndex: 1,
    },
    {
        id: "core-11",
        category: "Numerical Ability",
        question: "If an employee's monthly salary is Rs. 24,000, what is their approximate per-day pay in a 30-day month?",
        options: ["Rs. 600", "Rs. 700", "Rs. 800", "Rs. 900"],
        correctIndex: 2,
    },
    {
        id: "core-12",
        category: "Logical Reasoning",
        question: "Find the missing number: 2, 4, 8, 16, ___",
        options: ["24", "28", "30", "32"],
        correctIndex: 3,
    },
    {
        id: "core-13",
        category: "Workplace Ethics",
        question: "What should you do with confidential client documents on your desk before leaving the office?",
        options: ["Leave them open on the desk", "Store them securely in a locked drawer or folder", "Share photos of them with friends", "Throw them in the open bin"],
        correctIndex: 1,
    },
    {
        id: "core-14",
        category: "Communication",
        question: "Which email subject line is clearest for sending a monthly report?",
        options: ["Hi", "File attached", "Monthly Performance Report - December 2026", "Urgent open now"],
        correctIndex: 2,
    },
    {
        id: "core-15",
        category: "Numerical Ability",
        question: "If 5 pens cost Rs. 75, how much do 2 pens cost?",
        options: ["Rs. 25", "Rs. 30", "Rs. 35", "Rs. 40"],
        correctIndex: 1,
    },
];

const SALES_BD_QUESTIONS = [
    {
        id: "sales-01",
        category: "Sales & BD",
        question: "What is the primary goal of a discovery call with a new business lead?",
        options: ["Read a script without listening", "Understand the client's needs and challenges", "Ask for payment immediately", "End the call within 10 seconds"],
        correctIndex: 1,
    },
    {
        id: "sales-02",
        category: "Sales & BD",
        question: "What does B2B stand for in business development?",
        options: ["Back to Basics", "Business to Business", "Buy to Build", "Brand to Buyer"],
        correctIndex: 1,
    },
    {
        id: "sales-03",
        category: "Sales & BD",
        question: "A prospect says 'Your service is too expensive.' What is the best response?",
        options: ["Hang up immediately", "Explain the value, ROI, and benefits they receive", "Agree and say nothing", "Argue with the prospect"],
        correctIndex: 1,
    },
    {
        id: "sales-04",
        category: "Sales & BD",
        question: "Why is updating a CRM after every client call important?",
        options: ["To waste time", "To track follow-ups, notes, and deal status accurately", "To delete customer contacts", "It is not important"],
        correctIndex: 1,
    },
    {
        id: "sales-05",
        category: "Sales & BD",
        question: "What is a 'Warm Lead'?",
        options: ["Someone who blocked your number", "A prospect who has shown interest in your product or service", "A random phone number", "An inactive vendor"],
        correctIndex: 1,
    },
    {
        id: "sales-06",
        category: "Sales & BD",
        question: "If a client asks for a follow-up call next Tuesday at 11 AM, what should you do?",
        options: ["Wait for them to call you", "Set a calendar reminder and call promptly at 11 AM", "Call them at 5 PM instead", "Forget about it"],
        correctIndex: 1,
    },
    {
        id: "sales-07",
        category: "Sales & BD",
        question: "If your monthly sales target is Rs. 2,00,000 and you have achieved Rs. 1,50,000, what percentage of the target is completed?",
        options: ["60%", "70%", "75%", "80%"],
        correctIndex: 2,
    },
    {
        id: "sales-08",
        category: "Sales & BD",
        question: "What does 'Follow-up' mean in client relationship management?",
        options: ["Never contacting a client again", "Reconnecting with a prospect or client at the agreed time", "Sending spam emails daily", "Cancelling a deal"],
        correctIndex: 1,
    },
    {
        id: "sales-09",
        category: "Sales & BD",
        question: "Which skill is MOST important for building long-term client relationships?",
        options: ["Active listening and reliability", "Talking nonstop", "Making false promises", "Ignoring complaints"],
        correctIndex: 0,
    },
    {
        id: "sales-10",
        category: "Sales & BD",
        question: "What should be included in a professional business proposal?",
        options: ["Only a company logo", "Scope of work, pricing, timeline, and deliverables", "Personal hobbies", "Blank pages"],
        correctIndex: 1,
    },
    {
        id: "sales-11",
        category: "Sales & BD",
        question: "If 20 out of 100 cold calls convert into meetings, what is the conversion rate?",
        options: ["10%", "15%", "20%", "25%"],
        correctIndex: 2,
    },
    {
        id: "sales-12",
        category: "Sales & BD",
        question: "When an existing client refers a new client to you, this is called:",
        options: ["A cold lead", "A referral lead", "A lost deal", "An audit"],
        correctIndex: 1,
    },
    {
        id: "sales-13",
        category: "Sales & BD",
        question: "What is the best way to handle an unhappy client?",
        options: ["Ignore their calls", "Listen calmly, apologize for the inconvenience, and offer a solution", "Blame another team member", "Tell them they are wrong"],
        correctIndex: 1,
    },
    {
        id: "sales-14",
        category: "Sales & BD",
        question: "In a regional or branch manager role, what helps a team meet targets consistently?",
        options: ["Clear weekly goals, coaching, and regular pipeline reviews", "No communication with the team", "Hiding target numbers", "Randomly changing prices"],
        correctIndex: 0,
    },
    {
        id: "sales-15",
        category: "Sales & BD",
        question: "What does ROI stand for?",
        options: ["Rate of Interest", "Return on Investment", "Risk of Income", "Record of Invoices"],
        correctIndex: 1,
    },
];

const OPS_CS_QUESTIONS = [
    {
        id: "ops-01",
        category: "Operations & CS",
        question: "What does SLA stand for in client operations?",
        options: ["Service Level Agreement", "Sales Lead Approval", "System Log Access", "Standard Leave Allowance"],
        correctIndex: 0,
    },
    {
        id: "ops-02",
        category: "Operations & CS",
        question: "When handling multiple client deliverables, what ensures zero missed deadlines?",
        options: ["Relying only on memory", "Maintaining a daily checklist and status tracker", "Checking emails once a week", "Working without priorities"],
        correctIndex: 1,
    },
    {
        id: "ops-03",
        category: "Operations & CS",
        question: "If a required document from a client is missing or blurry, what should you do?",
        options: ["Approve it anyway", "Politely request a clear copy from the client promptly", "Delete the file", "Wait a month to inform them"],
        correctIndex: 1,
    },
    {
        id: "ops-04",
        category: "Operations & CS",
        question: "What is the main purpose of an SOP (Standard Operating Procedure)?",
        options: ["To make work confusing", "To ensure consistent, accurate, and repeatable processes", "To replace all employees", "To delay client deliveries"],
        correctIndex: 1,
    },
    {
        id: "ops-05",
        category: "Operations & CS",
        question: "A customer ticket has been pending for 48 hours. What is the right action?",
        options: ["Close the ticket without replying", "Prioritize it, update the client, and escalate if blocked", "Delete the ticket", "Ignore it until next week"],
        correctIndex: 1,
    },
    {
        id: "ops-06",
        category: "Operations & CS",
        question: "In Excel, which function adds up a range of numbers?",
        options: ["=COUNT()", "=SUM()", "=TEXT()", "=FIND()"],
        correctIndex: 1,
    },
    {
        id: "ops-07",
        category: "Operations & CS",
        question: "Why is double-checking client names, GST numbers, and dates important before submission?",
        options: ["To avoid rejections, rework, and compliance delays", "It is not needed", "To slow down the team", "Only managers check accuracy"],
        correctIndex: 0,
    },
    {
        id: "ops-08",
        category: "Operations & CS",
        question: "What does 'Escalation' mean in operations?",
        options: ["Ignoring a problem", "Routing an unresolved or urgent issue to a senior/specialist", "Cancelling a client order", "Sending a promotional email"],
        correctIndex: 1,
    },
    {
        id: "ops-09",
        category: "Operations & CS",
        question: "If 18 out of 20 tasks are completed on time, what is the on-time completion rate?",
        options: ["80%", "85%", "90%", "95%"],
        correctIndex: 2,
    },
    {
        id: "ops-10",
        category: "Operations & CS",
        question: "What is the best tone for customer support communication?",
        options: ["Rude and brief", "Polite, empathetic, and solution-oriented", "Technical jargon only", "Sarcastic"],
        correctIndex: 1,
    },
    {
        id: "ops-11",
        category: "Operations & CS",
        question: "When handing over pending work before going on leave, what should you share with your teammate?",
        options: ["Nothing", "A clear handover note with status, links, and next steps", "Just say 'handle it'", "Delete all drafts"],
        correctIndex: 1,
    },
    {
        id: "ops-12",
        category: "Operations & CS",
        question: "What does TAT stand for in operations?",
        options: ["Total Account Tax", "Turnaround Time", "Team Attendance Tracker", "Target Action Table"],
        correctIndex: 1,
    },
    {
        id: "ops-13",
        category: "Operations & CS",
        question: "Which file format is best for sharing non-editable official certificates or invoices?",
        options: [".txt", ".pdf", ".tmp", ".exe"],
        correctIndex: 1,
    },
    {
        id: "ops-14",
        category: "Operations & CS",
        question: "If you spot a recurring error in a daily workflow, what should you do?",
        options: ["Keep repeating the mistake", "Document it and suggest a process fix to your lead", "Hide it", "Blame the client"],
        correctIndex: 1,
    },
    {
        id: "ops-15",
        category: "Operations & CS",
        question: "What does CSAT measure?",
        options: ["Employee attendance", "Customer Satisfaction", "Server speed", "Tax rate"],
        correctIndex: 1,
    },
];

const FINANCE_ANALYST_QUESTIONS = [
    {
        id: "fin-01",
        category: "Finance & Analysis",
        question: "If revenue is Rs. 5,00,000 and expenses are Rs. 3,50,000, what is the net profit?",
        options: ["Rs. 1,00,000", "Rs. 1,50,000", "Rs. 2,00,000", "Rs. 8,50,000"],
        correctIndex: 1,
    },
    {
        id: "fin-02",
        category: "Finance & Analysis",
        question: "Which financial statement shows Assets, Liabilities, and Equity at a specific point in time?",
        options: ["Cash Flow Statement", "Balance Sheet", "Sales Register", "Attendance Sheet"],
        correctIndex: 1,
    },
    {
        id: "fin-03",
        category: "Finance & Analysis",
        question: "What does GST stand for in India?",
        options: ["General Sales Tariff", "Goods and Services Tax", "Government Service Trust", "Gross Salary Tax"],
        correctIndex: 1,
    },
    {
        id: "fin-04",
        category: "Finance & Analysis",
        question: "In Excel, which function calculates the average of numbers in a range?",
        options: ["=MEAN()", "=AVERAGE()", "=TOTAL()", "=MID()"],
        correctIndex: 1,
    },
    {
        id: "fin-05",
        category: "Finance & Analysis",
        question: "If a stock or asset rises from Rs. 200 to Rs. 250, what is the percentage increase?",
        options: ["20%", "25%", "30%", "50%"],
        correctIndex: 1,
    },
    {
        id: "fin-06",
        category: "Finance & Analysis",
        question: "What is 'Primary Research'?",
        options: ["Reading old textbooks only", "Collecting original data directly via surveys, interviews, or observations", "Copying a competitor's website", "Guessing numbers"],
        correctIndex: 1,
    },
    {
        id: "fin-07",
        category: "Finance & Analysis",
        question: "What does 'Due Diligence' mean?",
        options: ["Skipping background checks", "A thorough investigation and verification before signing a deal or investment", "Paying late fees", "Sending an invoice"],
        correctIndex: 1,
    },
    {
        id: "fin-08",
        category: "Finance & Analysis",
        question: "What is the main purpose of bank reconciliation?",
        options: ["To match company cash book records with bank statement entries", "To close a bank account", "To print marketing flyers", "To calculate employee leave"],
        correctIndex: 0,
    },
    {
        id: "fin-09",
        category: "Finance & Analysis",
        question: "Which chart is best for showing trends over months or years?",
        options: ["Line Chart", "Pie Chart", "Word Cloud", "Scatter Plot without axes"],
        correctIndex: 0,
    },
    {
        id: "fin-10",
        category: "Finance & Analysis",
        question: "What does YoY stand for in business reporting?",
        options: ["Yesterday over Yesterday", "Year over Year", "Yield on Yard", "Year of Youth"],
        correctIndex: 1,
    },
    {
        id: "fin-11",
        category: "Finance & Analysis",
        question: "If 18% GST is added to a Rs. 1,000 service fee, what is the total invoice amount?",
        options: ["Rs. 1,018", "Rs. 1,180", "Rs. 1,800", "Rs. 1,200"],
        correctIndex: 1,
    },
    {
        id: "fin-12",
        category: "Finance & Analysis",
        question: "What is Working Capital?",
        options: ["Current Assets minus Current Liabilities", "Total Annual Salary", "Office Rent only", "Fixed Assets plus Tax"],
        correctIndex: 0,
    },
    {
        id: "fin-13",
        category: "Finance & Analysis",
        question: "Before presenting a research report to management, what should you verify?",
        options: ["Font color only", "Data sources, calculations, and key takeaways", "Nothing, send raw unformatted notes", "Only the cover page"],
        correctIndex: 1,
    },
    {
        id: "fin-14",
        category: "Finance & Analysis",
        question: "What does KPI stand for?",
        options: ["Key Performance Indicator", "Known Profit Index", "Key Payment Invoice", "Knowledge Process Input"],
        correctIndex: 0,
    },
    {
        id: "fin-15",
        category: "Finance & Analysis",
        question: "In Excel, VLOOKUP or XLOOKUP is used to:",
        options: ["Change cell colors", "Search for a value in a table and return a matching value", "Print a sheet", "Delete rows"],
        correctIndex: 1,
    },
];

const LEGAL_CERT_QUESTIONS = [
    {
        id: "leg-01",
        category: "Legal & Compliance",
        question: "What does NDA stand for?",
        options: ["National Development Act", "Non-Disclosure Agreement", "New Document Approval", "No Data Access"],
        correctIndex: 1,
    },
    {
        id: "leg-02",
        category: "Legal & Compliance",
        question: "Why is ISO certification valuable for a business?",
        options: ["It guarantees free electricity", "It demonstrates standardized quality, safety, or security processes", "It replaces tax filing", "It is only for schools"],
        correctIndex: 1,
    },
    {
        id: "leg-03",
        category: "Legal & Compliance",
        question: "What is a Trademark used to protect?",
        options: ["A brand name, logo, or slogan", "A building's electricity meter", "An employee's lunch break", "A bank loan"],
        correctIndex: 0,
    },
    {
        id: "leg-04",
        category: "Legal & Compliance",
        question: "What does FSSAI regulate in India?",
        options: ["Software exports", "Food safety and standards", "Stock market trading", "Road construction"],
        correctIndex: 1,
    },
    {
        id: "leg-05",
        category: "Legal & Compliance",
        question: "Which body registers companies and LLPs in India?",
        options: ["Ministry of Corporate Affairs (MCA / ROC)", "RBI", "TRAI", "ISRO"],
        correctIndex: 0,
    },
    {
        id: "leg-06",
        category: "Legal & Compliance",
        question: "What is an MoU?",
        options: ["Memorandum of Understanding", "Mode of Utility", "Management of Units", "Monthly Order Update"],
        correctIndex: 0,
    },
    {
        id: "leg-07",
        category: "Legal & Compliance",
        question: "Before submitting a client's certification application, what must be checked first?",
        options: ["Completeness, validity, and accuracy of all supporting documents", "Only the applicant's favorite color", "Nothing, submit blank forms", "Wait for expiry"],
        correctIndex: 0,
    },
    {
        id: "leg-08",
        category: "Legal & Compliance",
        question: "What does MSME stand for?",
        options: ["Micro, Small and Medium Enterprises", "Major State Market Entity", "Modern Software Management Engine", "Monthly Sales Margin Estimate"],
        correctIndex: 0,
    },
    {
        id: "leg-09",
        category: "Legal & Compliance",
        question: "What is a Copyright primarily used for?",
        options: ["Protecting original literary, artistic, music, or software works", "Registering land ownership", "Issuing driving licenses", "Collecting GST"],
        correctIndex: 0,
    },
    {
        id: "leg-10",
        category: "Legal & Compliance",
        question: "What does 'Compliance' mean in a corporate setting?",
        options: ["Ignoring government rules", "Following applicable laws, regulations, and internal policies", "Working overtime daily", "Deleting old contracts"],
        correctIndex: 1,
    },
    {
        id: "leg-11",
        category: "Legal & Compliance",
        question: "What is a Patent granted for?",
        options: ["A new and useful invention", "A company logo", "A store receipt", "An employment letter"],
        correctIndex: 0,
    },
    {
        id: "leg-12",
        category: "Legal & Compliance",
        question: "When reviewing a contract, what should you pay special attention to?",
        options: ["Scope, payment terms, liability, termination, and confidentiality", "Only the page numbers", "Font size only", "Nothing"],
        correctIndex: 0,
    },
    {
        id: "leg-13",
        category: "Legal & Compliance",
        question: "What is BIS certification in India related to?",
        options: ["Bureau of Indian Standards (product quality & safety standards)", "Banking Interest System", "Business Income Summary", "Board of IT Services"],
        correctIndex: 0,
    },
    {
        id: "leg-14",
        category: "Legal & Compliance",
        question: "What is an Affidavit?",
        options: ["A written statement confirmed by oath or affirmation for legal use", "A marketing brochure", "A salary slip", "A bank cheque"],
        correctIndex: 0,
    },
    {
        id: "leg-15",
        category: "Legal & Compliance",
        question: "Why should statutory deadlines (like GST/ROC filings) be tracked in advance?",
        options: ["To avoid penalties, late fees, and legal notices", "To pay extra fines", "Deadlines do not matter", "To delay audits"],
        correctIndex: 0,
    },
];

const TECH_DEV_QUESTIONS = [
    {
        id: "dev-01",
        category: "Software Development",
        question: "What does HTML stand for?",
        options: ["HyperText Markup Language", "High Tech Machine Language", "Hyperlink Transfer Mode", "Home Tool Markup Logic"],
        correctIndex: 0,
    },
    {
        id: "dev-02",
        category: "Software Development",
        question: "Which HTTP method is typically used to fetch/read data from an API?",
        options: ["POST", "GET", "DELETE", "PATCH"],
        correctIndex: 1,
    },
    {
        id: "dev-03",
        category: "Software Development",
        question: "What is Git used for in software development?",
        options: ["Designing logos", "Version control and tracking code changes", "Sending bulk emails", "Hosting databases"],
        correctIndex: 1,
    },
    {
        id: "dev-04",
        category: "Software Development",
        question: "What does API stand for?",
        options: ["Application Programming Interface", "Automated Process Integration", "Active Page Index", "Advanced Program Input"],
        correctIndex: 0,
    },
    {
        id: "dev-05",
        category: "Software Development",
        question: "Which HTTP status code means 'Not Found'?",
        options: ["200", "201", "404", "500"],
        correctIndex: 2,
    },
    {
        id: "dev-06",
        category: "Software Development",
        question: "In CSS, which property changes the text color of an element?",
        options: ["background-color", "font-size", "color", "border"],
        correctIndex: 2,
    },
    {
        id: "dev-07",
        category: "Software Development",
        question: "What does JSON stand for?",
        options: ["JavaScript Object Notation", "Java Standard Output Name", "Joined System Object Network", "JavaScript Online Node"],
        correctIndex: 0,
    },
    {
        id: "dev-08",
        category: "Software Development",
        question: "Why should passwords never be stored in plain text in a database?",
        options: ["It uses too much space", "If the database is leaked, user accounts would be compromised", "Databases cannot store text", "It makes the UI slower"],
        correctIndex: 1,
    },
    {
        id: "dev-09",
        category: "Software Development",
        question: "What is a 'Bug' in software?",
        options: ["A hardware cable", "An error or unexpected behavior in a program", "A database backup", "A CSS framework"],
        correctIndex: 1,
    },
    {
        id: "dev-10",
        category: "Software Development",
        question: "In JavaScript, what keyword declares a variable whose reference cannot be reassigned?",
        options: ["var", "let", "const", "static"],
        correctIndex: 2,
    },
    {
        id: "dev-11",
        category: "Software Development",
        question: "What is 'Responsive Design'?",
        options: ["Making a website look good on mobile, tablet, and desktop screens", "Making a server restart every hour", "Using only dark colors", "Disabling mobile access"],
        correctIndex: 0,
    },
    {
        id: "dev-12",
        category: "Software Development",
        question: "Which database is a NoSQL document database?",
        options: ["MongoDB", "PostgreSQL", "MySQL", "SQLite"],
        correctIndex: 0,
    },
    {
        id: "dev-13",
        category: "Software Development",
        question: "What should a developer do before pushing code to production?",
        options: ["Test changes and check for build/runtime errors", "Delete all tests", "Push without checking", "Disable authentication"],
        correctIndex: 0,
    },
    {
        id: "dev-14",
        category: "Software Development",
        question: "What does HTTPS add over HTTP?",
        options: ["Faster CPU", "Encrypted and secure communication", "Larger images", "Free hosting"],
        correctIndex: 1,
    },
    {
        id: "dev-15",
        category: "Software Development",
        question: "In React, what are reusable UI building blocks called?",
        options: ["Tables", "Components", "Schemas", "Controllers"],
        correctIndex: 1,
    },
];

const CREATIVE_MEDIA_QUESTIONS = [
    {
        id: "cre-01",
        category: "Creative & Media",
        question: "What is the standard aspect ratio for vertical social media Reels/Shorts?",
        options: ["16:9", "9:16", "4:3", "1:1"],
        correctIndex: 1,
    },
    {
        id: "cre-02",
        category: "Creative & Media",
        question: "What does CTA stand for in content and social media marketing?",
        options: ["Call To Action", "Creative Text Alignment", "Content Time Analysis", "Color Tone Adjustment"],
        correctIndex: 0,
    },
    {
        id: "cre-03",
        category: "Creative & Media",
        question: "Which color format is best for digital screens (web & mobile)?",
        options: ["CMYK", "RGB", "Pantone Print", "Grayscale only"],
        correctIndex: 1,
    },
    {
        id: "cre-04",
        category: "Creative & Media",
        question: "Why are subtitles/captions helpful on promotional videos?",
        options: ["Many viewers watch videos on mute", "They reduce video length", "They remove audio", "They are only for cinema"],
        correctIndex: 0,
    },
    {
        id: "cre-05",
        category: "Creative & Media",
        question: "What makes a social media 'Hook' effective in the first 3 seconds?",
        options: ["A long blank screen", "A clear, engaging visual or question that grabs attention", "Small unreadable text", "No sound or motion"],
        correctIndex: 1,
    },
    {
        id: "cre-06",
        category: "Creative & Media",
        question: "Which image format supports a transparent background?",
        options: ["JPG", "PNG", "BMP", "TXT"],
        correctIndex: 1,
    },
    {
        id: "cre-07",
        category: "Creative & Media",
        question: "What is 'Brand Consistency' in design?",
        options: ["Using random fonts and colors on every post", "Using consistent logo, colors, typography, and tone across all creatives", "Copying another brand's logo", "Never using a logo"],
        correctIndex: 1,
    },
    {
        id: "cre-08",
        category: "Creative & Media",
        question: "What is B-Roll in video editing?",
        options: ["Deleted footage", "Supplemental footage used to enrich the main story", "Background music only", "The export button"],
        correctIndex: 1,
    },
    {
        id: "cre-09",
        category: "Creative & Media",
        question: "Which resolution is commonly referred to as Full HD?",
        options: ["640x480", "1280x720", "1920x1080", "400x400"],
        correctIndex: 2,
    },
    {
        id: "cre-10",
        category: "Creative & Media",
        question: "Before publishing any graphic or video, what should you double-check?",
        options: ["Spelling, brand logo placement, audio sync, and dimensions", "Nothing", "Only the file name", "Delete the project file first"],
        correctIndex: 0,
    },
    {
        id: "cre-11",
        category: "Creative & Media",
        question: "What does 'White Space' (negative space) do in graphic design?",
        options: ["Wastes screen area", "Improves readability and gives the layout a clean, premium look", "Breaks the export", "Hides the title"],
        correctIndex: 1,
    },
    {
        id: "cre-12",
        category: "Creative & Media",
        question: "What is the standard frame rate for smooth standard web video?",
        options: ["5 fps", "10 fps", "30 fps or 60 fps", "2 fps"],
        correctIndex: 2,
    },
    {
        id: "cre-13",
        category: "Creative & Media",
        question: "Why should you use royalty-free or licensed music/assets for company videos?",
        options: ["To avoid copyright strikes and legal issues", "Because licensed music is louder", "It is not necessary", "To make files larger"],
        correctIndex: 0,
    },
    {
        id: "cre-14",
        category: "Creative & Media",
        question: "What is a Thumbnail's main purpose on YouTube or video platforms?",
        options: ["To hide the video topic", "To attract clicks by clearly summarizing the video visually", "To slow down loading", "To replace the video"],
        correctIndex: 1,
    },
    {
        id: "cre-15",
        category: "Creative & Media",
        question: "Which tool feature helps align text and objects cleanly in design software?",
        options: ["Grid & Smart Guides", "Blur tool", "Eraser", "Noise filter"],
        correctIndex: 0,
    },
];

const ALL_POOL_QUESTIONS = [
    ...CORE_QUESTIONS,
    ...SALES_BD_QUESTIONS,
    ...OPS_CS_QUESTIONS,
    ...FINANCE_ANALYST_QUESTIONS,
    ...LEGAL_CERT_QUESTIONS,
    ...TECH_DEV_QUESTIONS,
    ...CREATIVE_MEDIA_QUESTIONS,
];

const QUESTION_BY_ID = new Map(ALL_POOL_QUESTIONS.map((q) => [q.id, q]));

function getDepartmentBank(roleOrDept) {
    const r = String(roleOrDept || "").trim().toLowerCase();
    let specialist = SALES_BD_QUESTIONS;
    if (["ops executive", "operation", "operations", "cs", "hr recruiter", "hr"].includes(r)) {
        specialist = OPS_CS_QUESTIONS;
    }
    else if (["financial analyst", "research", "analyst", "finance"].includes(r)) {
        specialist = FINANCE_ANALYST_QUESTIONS;
    }
    else if (["lawyer", "certification analyst", "legal"].includes(r)) {
        specialist = LEGAL_CERT_QUESTIONS;
    }
    else if (["developer", "engineering", "tech"].includes(r)) {
        specialist = TECH_DEV_QUESTIONS;
    }
    else if (["content creator", "content creater", "designer", "video editor"].includes(r)) {
        specialist = CREATIVE_MEDIA_QUESTIONS;
    }
    // 15 Core + 15 Department-specific = 30 questions for every department
    return [...CORE_QUESTIONS, ...specialist];
}

function pickRandom10QuestionIds(roleOrDept) {
    const bank = [...getDepartmentBank(roleOrDept)];
    for (let i = bank.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bank[i], bank[j]] = [bank[j], bank[i]];
    }
    return bank.slice(0, 10).map((q) => q.id);
}

function getPublicQuestionsByIds(questionIds) {
    return (questionIds || [])
        .map((id) => QUESTION_BY_ID.get(id))
        .filter(Boolean)
        .map((q) => ({
        id: q.id,
        category: q.category,
        question: q.question,
        options: q.options,
    }));
}

function gradeAptitudeAnswers(questionIds, answers) {
    const ids = Array.isArray(questionIds) ? questionIds : [];
    const ans = Array.isArray(answers) ? answers : [];
    let score = 0;
    for (let i = 0; i < ids.length; i++) {
        const q = QUESTION_BY_ID.get(ids[i]);
        if (q && Number(ans[i]) === q.correctIndex) {
            score++;
        }
    }
    const total = ids.length || 10;
    const passed = score >= 6;
    return { score, total, passed };
}

module.exports = {
    CORE_QUESTIONS,
    ALL_POOL_QUESTIONS,
    getDepartmentBank,
    pickRandom10QuestionIds,
    getPublicQuestionsByIds,
    gradeAptitudeAnswers,
};
