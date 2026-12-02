<!-- agb:doc user-manual -->
<!-- agb:sources .ab/prd.json@a0a7da2d8c41 docs/deliverables/PRD.md@c22dd7154f5f -->

# University Course Enrollment Cycle — User Manual

<!-- agb:section cover -->
| Item | Value |
|---|---|
| Project name | University Course Enrollment Cycle |
| Document | User Manual |
| Document number | UCE-UM |
| Version | 1.0 |
| Date | 2026-12-02 |
| Confidentiality | Confidential |
| Client | University (to be confirmed) |
| Prepared by | 57Blocks |

## Revision History
<!-- agb:section revision -->
| Version | Date | Changes | Author |
|---|---|---|---|
| 1.0 | 2026-12-02 | First release | 57Blocks |

## Contents
<!-- agb:section toc -->
- [1. Introduction](#1-introduction)
- [2. Roles and Permissions](#2-roles-and-permissions)
- [3. Getting Started](#3-getting-started)
- [5. How-to Guides](#5-how-to-guides)
- [6. FAQ](#6-faq)
- [7. Glossary](#7-glossary)

## 1. Introduction
<!-- agb:section intro -->

**Course Enrollment** is the university's web application for applying to course sections and allocating seats fairly.

- **Students** browse the sections open for applications, apply, change their mind while applications are open, and see whether they were enrolled and why.
- **Secretaries** (enrollment office) set up disciplines, sections and enrollment cycles, enter students' academic data, run the automatic seat allocation, and publish the results.

Seats are allocated automatically. Within each section, students who meet the prerequisites are ranked by completed credits, then grade average, then the time they applied, then student ID.

**Access.** Open the address provided by your university's IT team in a web browser. Supported: the latest two versions of Chrome, Edge, Firefox and Safari on a computer, Safari on iPhone/iPad (iOS 16 or later), and Chrome on Android. The application adapts to small screens: on a phone the menu is behind the menu button at the top.

## 2. Roles and Permissions
<!-- agb:section roles -->

| You can… | Student | Secretary |
|---|---|---|
| See the sections open for applications and apply | Yes | — |
| Cancel your own application while applications are open | Yes | — |
| See your own applications and results | Yes | — |
| See your own academic data | Yes (read-only) | — |
| Create and edit disciplines, sections and cycles | — | Yes |
| Enter and correct students' academic data | — | Yes |
| Open and close applications, run the decision, publish results | — | Yes |
| See all applications, results and the audit log | — | Yes |
| Cancel a student's application | — | No |
| Delete disciplines, sections, cycles or academic data | No | No |

Your role is set on your account and appears through the menu you see after signing in. If a page says **You do not have permission to access this page.**, that page belongs to the other role. If you think your account has the wrong role, contact the enrollment office.

## 3. Getting Started
<!-- agb:section getting-started -->

### Signing in

1. Open the application. The **Sign in** page appears.
2. Enter your **Email** and **Password**, then click **Sign in**.

**Afterwards**: students land on **Available Offerings**; secretaries land on the **Cycle Management Dashboard**.

**If it fails**: the page shows **Email or password is incorrect.** After several failed attempts, sign-in is blocked for a few minutes; wait and try again. There is no "forgot password" function: ask the enrollment office or IT for a new password.

> 📷 Screenshot: Sign in page — email and password fields

### The main screen

- **Top bar**: the name **Course Enrollment**, your menu, your name, and **Sign out**.
- **Student menu**: **Available Offerings**, **My Applications & Results**, **My Academic Data**.
- **Secretary menu**: **Cycle Management Dashboard**, **Disciplines**, **Offerings**, **Student Academic Data**, **Results**, **Audit Log**.
- If the connection drops, a banner says **Connection problem. Check your network and try again.** Click **Retry**; what you typed is kept.
- Long lists show 50 rows per page, with page controls under the list.

### Your first task (student): apply to a section

1. In **Available Offerings**, click the section you want.
2. Check the prerequisites and the application window, then click **Apply**.

**Afterwards**: the application page shows **Status: Submitted** and the time you applied.

## 5. How-to Guides
<!-- agb:section operations -->

### 5.1 How an enrollment cycle works

Each academic period (for example "2026 Spring") can have up to three enrollment cycles, run one after another. Cycle 2 offers only the seats left after cycle 1, and so on.

| Cycle status | Meaning | What happens |
|---|---|---|
| Draft/Setup | Being prepared | The Secretary edits the cycle; students cannot apply yet |
| Open for Applications | Students may apply | Students apply and cancel; the Secretary closes it when the window ends |
| Closed | Applications closed | The Secretary runs the decision; students see **Pending decision** |
| Decision Processing | Seats are being allocated | Editing of setup data is locked until it finishes |
| Results Published | Final | Students see their results; nothing can change any more |

| Application status | Meaning |
|---|---|
| Submitted | Your application is in; you can still cancel while applications are open |
| Canceled | You canceled it (it stays in your list) |
| Pending decision | Applications are closed; results are not published yet |
| Enrolled | You got a seat |
| Rejected | No seat; the reason is shown |

### 5.2 Students

#### 5.2.1 Apply to a section
**Role**: Student
1. Click **Available Offerings** in the menu. The list shows the sections of the cycle currently open that still have seats.
2. Click a section to open its details: discipline, period, section, prerequisites, cycle status and application window.
3. Click **Apply**.

**Afterwards**: you see your application with **Status: Submitted** and the time it was submitted. That time matters: it breaks ties when students have the same credits and grade average.

**Watch out**
- **You already have an active application for this offering.** — you already applied; open it from **My Applications & Results**.
- **Applications are not open for this cycle.** — the cycle is not open (not yet, or already closed).
- **You are already enrolled in this offering.** — you got a seat in this section in an earlier cycle.
- You can apply to several sections in the same cycle.
- You may apply even if you do not meet a prerequisite, but you will be rejected for it when the decision runs.

#### 5.2.2 Cancel an application, or apply again
**Role**: Student
1. Click **My Applications & Results** and open the application.
2. Click **Cancel Application**.

**Afterwards**: the status becomes **Canceled** and the message **Application canceled.** appears. To apply again, go back to the section and click **Apply**; you get a new application with a new time (the earlier time is not kept).

**Watch out**: once applications are closed you can no longer cancel; the page says **Applications are not open for this cycle.**

#### 5.2.3 See your results
**Role**: Student
1. Click **My Applications & Results**. All your applications from every cycle are listed, newest first.
2. Open an application to see its status and, once results are published, the reason.

**Afterwards**: **Enrolled** means you have a seat. **Rejected** shows why: the prerequisite was not completed, or there were no seats left for your rank. If you were rejected, you are not moved automatically to the next cycle; apply again when it opens. If you have no applications yet, the page says **You have not applied to any offerings yet.** with a link to **Browse Available Offerings**.

#### 5.2.4 Check your academic data
**Role**: Student
1. Click **My Academic Data**.

**Afterwards**: you see your completed credits, grade average, completed disciplines and review status. You cannot edit them. If it says **Needs Secretary review.**, your data is incomplete; contact the enrollment office, because results cannot be calculated until it is complete.

### 5.3 Secretaries — setting up

#### 5.3.1 Register a discipline
**Role**: Secretary
1. Click **Disciplines**, then **Create Discipline**.
2. Fill in **Code**, **Name**, **Credit value**, and choose any **Prerequisites**.
3. Click **Save**.

**Afterwards**: the message **Discipline saved.** appears and the discipline is in the list.

**Watch out**
- **Enter a discipline code.** / **Enter a discipline name.** / **Enter the credit value.** — required fields are empty.
- **Credit value must be a whole number of 1 or more.**
- **A discipline with this code already exists.** — codes are unique, regardless of upper or lower case.
- **A discipline cannot be its own prerequisite.**
- Clicking **Cancel** with unsaved changes asks **Discard unsaved changes?** — choose **Discard** or **Keep editing**.

#### 5.3.2 Create a section (offering)
**Role**: Secretary
1. Click **Offerings**, then **Create Offering**.
2. Choose the **Discipline**, then fill in **Academic period** (for example "2026 Fall"), **Section code** and **Seat capacity**.
3. Click **Save**.

**Afterwards**: **Offering saved.** appears.

**Watch out**: **Seat capacity must be a whole number of 1 or more.**; **An offering with this discipline, period, and section already exists.** Reducing the capacity of a section later is allowed; if fewer seats remain than were already filled, later cycles simply have no seats for it.

#### 5.3.3 Create an enrollment cycle
**Role**: Secretary
1. Click **Cycle Management Dashboard**, then **Create Cycle**.
2. Fill in **Cycle number** (1, 2 or 3), **Academic period**, **Application start**, **Application end** and, if you wish, **Decision action date (optional)**.
3. Click **Save**.

**Afterwards**: **Cycle saved.** appears and the cycle is in **Draft/Setup**.

**Watch out**: **Cycle number must be 1, 2, or 3.**; **Application end must be after application start.**; **This cycle number is already used for this academic period.** Once a cycle is opened, its fields can no longer be edited.

#### 5.3.4 Enter or correct a student's academic data
**Role**: Secretary
1. Click **Student Academic Data**. The **Review status** column shows who needs attention.
2. Open the student, fill in **Completed credits**, **Grade average** and **Completed disciplines**.
3. Click **Save**.

**Afterwards**: **Student academic data saved.** appears. The status becomes **Complete** only when all three are filled; otherwise it stays **Needs review**.

**Watch out**: **Completed credits must be a whole number of 0 or more.**; **Grade average must be between 0 and 10.** (up to two decimals).

### 5.4 Secretaries — running a cycle

#### 5.4.1 Open and close applications
**Role**: Secretary
1. Open the cycle from the **Cycle Management Dashboard**.
2. Click **Open applications**.
3. When the application window ends, click **Close applications**.

**Afterwards**: the status changes to **Open for Applications**, then **Closed**. Opening and closing is always done by you: the dates are shown for information and do not open or close the cycle by themselves.

**Watch out**: **Add at least one offering for this period before opening the cycle.**; **The previous cycle must publish results before this cycle can open.** The Cycle Detail page also lists the period's sections and the cycle's applications (student, section, time, status).

#### 5.4.2 Run the decision
**Role**: Secretary
1. Open the closed cycle and click **Run Decision**.
2. Wait while the status shows processing; the page updates by itself.

**Afterwards**: the cycle is **Closed** again and **Results** shows the outcome, ready to publish.

**Watch out**
- **Resolve all student academic data before running the decision.** — at least one applicant's data is incomplete. The dashboard flags such cycles; follow the link to **Student Academic Data**, complete the data, and run again.
- **Decision processing is already in progress.** — a run is already going.
- While a run is processing, edit pages show **Editing is locked while decision processing is in progress.**
- **Decision run failed. No results were changed. Run the decision again.** — something went wrong (or it took over 10 minutes); nothing was lost, so run it again.

#### 5.4.3 Review, correct and publish results
**Role**: Secretary
1. Click **Results** (or **View results** on the cycle) and select the cycle.
2. For each section, review the enrolled students with their rank, the rejected students with the reason, and the remaining seats.
3. If you find a data mistake, correct it (for example a seat capacity or a student's credits) and click **Rerun Decision**. The new result replaces the previous one once it completes.
4. Click **Publish Results**, read **Publish results for this cycle? Published results are final and cannot be changed.**, and click **Publish**.

**Afterwards**: **Results published and locked.** appears and students can see their results.

**Watch out**: after publishing, nothing can be rerun or changed; trying shows **Results are already published and locked.**

#### 5.4.4 Check the audit log
**Role**: Secretary
1. Click **Audit Log**.

**Afterwards**: every change that affects results is listed, newest first: time, who did it, what changed, and the value before and after (for example a seat capacity "2 → 3"). If nothing has changed yet, it shows **No changes recorded.**

## 6. FAQ
<!-- agb:section faq -->

**I cannot sign in.** Check your email and password. After several failed attempts, wait a few minutes. There is no self-service password reset; contact the enrollment office or IT.

**I do not see a section I want.** Only sections of the cycle currently open, and only those with seats left, are listed. If no cycle is open, the page says **No offerings are currently open for applications.**

**Why does my application say Pending decision?** Applications are closed and the results are not published yet.

**Why was I rejected?** Open the application: the reason is either a missing prerequisite or no seats left for your rank.

**Can I see how many seats are left or my rank?** No. Students see their result and its reason only.

**(Secretary) Run Decision is refused.** Read the message: incomplete academic data, a run already in progress, or a cycle that is not closed.

**(Secretary) I published by mistake.** Published results cannot be changed in the application. Contact the project team.

**A page says "You do not have permission to access this page."** It belongs to the other role. Use **Return to home**.

## 7. Glossary
<!-- agb:section glossary -->

| Term | Meaning |
|---|---|
| Discipline | A course, with a code, a credit value and prerequisite courses |
| Offering (section) | One section of a course in an academic period, with a number of seats |
| Academic period | The term, for example "2026 Spring" |
| Enrollment cycle | One round of applications and seat allocation for a period; at most three per period |
| Prerequisite | A course you must have completed before you can be enrolled in another |
| Academic data | Your completed credits, grade average and completed courses, entered by the enrollment office |
| Needs Secretary review | Your academic data is incomplete, which holds up the results |
| Decision | The automatic check of prerequisites, ranking and seat allocation |
| Publish | Making the results visible to students; after that they are final |
| Audit log | The record of all changes that affect results |
