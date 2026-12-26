// Bengali UI copy (PRD C.14, DESIGN_SYSTEM §6: তুমি form, short, no blame).
//   // DOC    = taken verbatim from the PRD / UI_PAGE_INVENTORY / DESIGN_SYSTEM
//   // DRAFT  = written in P2-S1b for the student shell, Home and question page; awaiting founder review
//   // founder-approved = written in P2-S1b and approved by the founder in the PR #33 review
//   Every other string was reviewed and approved by the founder at Gate 1 (P1-S2 and P1-S3).
export const bn = {
  app: { name: 'TestCraftEdu', placeholder: 'শীঘ্রই আসছে' },
  common: {
    retry: 'আবার চেষ্টা করো', // DOC
    home: 'হোমে যাও', // DOC
    adminHome: 'অ্যাডমিন হোম', // DOC
    reference: 'রেফারেন্স', // DOC
    working: 'হচ্ছে…', // DOC (§4.1 loading label)
    cancel: 'বাদ দাও',
    or: 'অথবা',
    offlineBanner: 'অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো', // DOC (ADM states)
    showPassword: 'পাসওয়ার্ড দেখাও',
    hidePassword: 'পাসওয়ার্ড লুকাও',
    email: 'ইমেইল',
    password: 'পাসওয়ার্ড',
    signIn: 'সাইন ইন',
    signInAction: 'সাইন ইন করো',
    signOut: 'সাইন আউট', // DOC (AUTH-06)
    backToSignIn: 'সাইন ইনে ফিরে যাও',
    rateLimited: 'একটু পরে আবার চেষ্টা করো', // DOC (AUTH-03)
    skipToContent: 'মূল অংশে যাও',
    menu: 'মেনু',
    close: 'বন্ধ করো',
  },
  login: {
    title: 'সাইন ইন',
    valueLine: 'তোমার এইচএসসি প্রস্তুতির প্রশ্ন, অনুশীলন আর পরীক্ষা এক জায়গায়।',
    google: 'Google দিয়ে চালিয়ে যাও', // DOC
    submit: 'সাইন ইন করো',
    forgot: 'পাসওয়ার্ড ভুলে গেছ?', // DOC
    invalid: 'ইমেইল বা পাসওয়ার্ড মেলেনি', // DOC
    deleted: 'অ্যাকাউন্ট মুছে ফেলার অনুরোধ নেওয়া হয়েছে। তুমি সব ডিভাইস থেকে সাইন-আউট হয়েছ।', // DRAFT (OV-20)
    suspended: 'এই অ্যাকাউন্টটি এখন ব্যবহার করা যাচ্ছে না। সাহায্যের জন্য যোগাযোগ করো:',
    accountNotLinked:
      'এই ইমেইলে আগেই পাসওয়ার্ড দিয়ে অ্যাকাউন্ট খোলা আছে। আগে পাসওয়ার্ড দিয়ে সাইন ইন করো।',
    resetRequired:
      'নিরাপত্তার জন্য তোমার পাসওয়ার্ড বদলাতে হবে। “পাসওয়ার্ড ভুলে গেছ?” থেকে নতুন পাসওয়ার্ড দাও।',
    offline: 'সাইন ইন করতে নেট লাগবে', // DOC
    genericError: 'সাইন ইন হয়নি। একটু পরে আবার চেষ্টা করো।',
    noAccount: 'অ্যাকাউন্ট নেই?', // DRAFT
    signupLink: 'ফ্রি অ্যাকাউন্ট খোলো', // DRAFT
  },
  signup: {
    title: 'অ্যাকাউন্ট খোলো', // DRAFT
    valueLine: 'ফ্রি অ্যাকাউন্টে তোমার অনুশীলন আর অগ্রগতি জমা থাকে।', // DRAFT
    google: 'Google দিয়ে চালিয়ে যাও', // DOC (AUTH-01)
    displayName: 'তোমার নাম', // DRAFT
    hscYear: 'এইচএসসি পরীক্ষার সাল (ঐচ্ছিক)', // DRAFT
    hscYearNone: 'এখন বলব না', // DRAFT
    passwordHint: 'কমপক্ষে ৮ অক্ষর', // DRAFT (C.1 student minimum)
    defaults: 'বিভাগ বিজ্ঞান, ভার্সন বাংলা ধরে নেওয়া হলো। পরে বদলানো যাবে।', // DRAFT (C.1 defaults)
    submit: 'অ্যাকাউন্ট খোলো', // DRAFT
    haveAccount: 'আগেই অ্যাকাউন্ট আছে?', // DRAFT
    loginLink: 'সাইন ইন করো', // DRAFT
    emailExists: 'এই ইমেইলে আগেই অ্যাকাউন্ট আছে। সাইন ইন করো।', // DRAFT (AUTH-02 error)
    weakPassword: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', // DRAFT (AUTH-02 error)
    invalid: 'নাম, ইমেইল আর পাসওয়ার্ড আবার দেখো।', // DRAFT
    offline: 'অ্যাকাউন্ট খুলতে নেট লাগবে', // DRAFT
    genericError: 'অ্যাকাউন্ট খোলা যায়নি। একটু পরে আবার চেষ্টা করো।', // DRAFT
  },
  about: {
    title: 'আমাদের কথা', // DRAFT
    description: 'TestCraftEdu-তে এইচএসসির বোর্ড প্রশ্ন আর অধ্যায়ভিত্তিক প্রশ্ন কীভাবে তৈরি ও যাচাই হয়।', // DRAFT (OG)
    whatTitle: 'TestCraftEdu কী', // DRAFT
    whatBody:
      'এইচএসসি শিক্ষার্থীদের জন্য প্রশ্নব্যাংক: বোর্ড প্রশ্ন ছাপা ক্রমে, অধ্যায় আর টাইপ ধরে প্রশ্ন, আর প্রতিটি প্রশ্নের উত্তর ও ব্যাখ্যা।', // DRAFT
    checkTitle: 'প্রশ্ন কীভাবে যাচাই হয়', // DRAFT
    checkBody:
      'প্রতিটি প্রশ্ন কনটেন্ট টিম হাতে যাচাই করে প্রকাশ করে। কোন বোর্ডে কোন সালে প্রশ্নটা এসেছিল, তা প্রশ্নের সঙ্গেই দেখানো থাকে।', // DOC (PUB-15 mock) + DRAFT
    aiTitle: 'এআই-এর সাহায্য নিয়ে', // DRAFT (Q14)
    aiBody:
      'কিছু ব্যাখ্যার খসড়া এআই-এর সাহায্যে লেখা হয়। সেগুলোও কনটেন্ট টিম হাতে যাচাই করার পরেই প্রকাশ হয়। কোথাও ভুল চোখে পড়লে আমাদের জানাও।', // DRAFT (Q14)
    boardLink: 'বোর্ড প্রশ্ন দেখো', // DRAFT
  },
  forgot: {
    title: 'পাসওয়ার্ড ভুলে গেছ?',
    help: 'ইমেইলটা দাও, রিসেট লিংক পাঠিয়ে দেব।',
    submit: 'লিংক পাঠাও', // DOC
    success: 'ইমেইল থাকলে লিংক চলে যাবে', // DOC
  },
  reset: {
    title: 'নতুন পাসওয়ার্ড',
    newPassword: 'নতুন পাসওয়ার্ড',
    confirm: 'আবার লেখো',
    hint: 'কমপক্ষে ৮ অক্ষর। স্টাফ অ্যাকাউন্টের জন্য ১২ অক্ষর।',
    submit: 'নতুন পাসওয়ার্ড সেভ করো', // DOC
    mismatch: 'দুটি পাসওয়ার্ড মেলেনি',
    tooShort: 'পাসওয়ার্ড আরও বড় করো',
    tooShortStaff: 'স্টাফ অ্যাকাউন্টের পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে',
    expired: 'লিংকের মেয়াদ শেষ', // DOC
    requestAgain: 'নতুন লিংক চাও',
    success: 'পাসওয়ার্ড সেভ হয়েছে। এবার সাইন ইন করো।',
  },
  verify: {
    title: 'ইমেইল যাচাই',
    verifying: 'যাচাই হচ্ছে…',
    success: 'ইমেইল যাচাই হয়েছে', // DOC
    continue: 'চালিয়ে যাও', // DOC
    expired: 'এই লিংকের মেয়াদ শেষ, অথবা আগেই ব্যবহার করা হয়েছে।',
    resend: 'নতুন লিংক পাঠাও',
    resendLimit: 'ঘণ্টায় সর্বোচ্চ ৩ বার পাঠানো যায়।',
    resent: 'নতুন লিংক পাঠানো হয়েছে',
  },
  devices: {
    title: 'ডিভাইস',
    help: 'যেসব ডিভাইসে তুমি সাইন ইন করা আছো।',
    thisDevice: 'এই ডিভাইস', // DOC
    activeNow: 'এখন সক্রিয়', // DOC
    signOut: 'সাইন আউট', // DOC
    onlyThis: 'শুধু এই ডিভাইসে সাইন ইন করা আছে', // DOC
    signInRequired: 'সাইন ইন করো', // DOC (AUTH-06 guest state)
    confirmTitle: 'সাইন আউট করো', // DOC (OV-06)
    confirmBody: 'এই ডিভাইসটি সাইন আউট হয়ে যাবে। আবার ব্যবহার করতে চাইলে নতুন করে সাইন ইন করতে হবে।',
    signedOut: 'ডিভাইসটি সাইন আউট হয়েছে',
    browserOs: '{browser} · {os}', // DOC format ("Chrome · Android")
  },
  admin: {
    title: 'অ্যাডমিন',
    welcome: 'স্বাগতম',
    yourRole: 'তোমার ভূমিকা',
    linksTitle: 'তুমি যা করতে পারো',
    noScreens: 'এখনো কোনো স্ক্রিন চালু হয়নি। শীঘ্রই আসছে।',
    newImport: 'নতুন ইমপোর্ট', // DOC (ADM-01 primary, Content Admin)
    account: 'অ্যাকাউন্ট',
    nav: {
      home: 'অ্যাডমিন হোম', // DOC
      academic: 'একাডেমিক কাঠামো',
      examBodies: 'পরীক্ষা বোর্ড',
      imports: 'ইমপোর্ট',
      questions: 'প্রশ্ন',
      reports: 'রিপোর্ট',
      modelTests: 'মডেল টেস্ট',
      payments: 'পেমেন্ট',
      plans: 'প্ল্যান',
      examSources: 'পরীক্ষার পেপার',
      duplicates: 'ডুপ্লিকেট',
      bulkActions: 'বাল্ক কাজ',
      paymentAccounts: 'রিসিভিং অ্যাকাউন্ট',
      users: 'ব্যবহারকারী', // DRAFT
      notices: 'নোটিশ', // DRAFT
      settings: 'সেটিংস', // DRAFT
      audit: 'অডিট লগ', // DRAFT
      devices: 'ডিভাইস',
    },
    roles: {
      STUDENT: 'শিক্ষার্থী',
      TEACHER: 'শিক্ষক',
      CONTENT_EDITOR: 'কনটেন্ট এডিটর',
      CONTENT_ADMIN: 'কনটেন্ট অ্যাডমিন', // DOC (SYS-03 example)
      ADMIN: 'অ্যাডমিন',
      SUPER_ADMIN: 'সুপার অ্যাডমিন',
    },
  },
  academic: {
    title: 'একাডেমিক কাঠামো',
    add: 'নতুন যোগ করো', // DOC (ADM-02 primary)
    addChild: 'এর নিচে যোগ করো',
    emptyTitle: 'এখনো কোনো কাঠামো নেই', // DOC (ADM-02 empty)
    emptyHint: 'HSC বিজ্ঞান কাঠামো তৈরি করতে সিড স্ক্রিপ্ট চালাও: pnpm db:seed-academic',
    noChildren: 'এর নিচে এখনো কিছু নেই',
    kinds: {
      level: 'স্তর',
      curriculum: 'সিলেবাস',
      subject: 'বিষয়',
      paper: 'পত্র',
      chapter: 'অধ্যায়',
      topic: 'টপিক',
    },
    status: {
      label: 'অবস্থা',
      ACTIVE: 'সক্রিয়',
      HIDDEN: 'লুকানো',
      ARCHIVED: 'আর্কাইভ করা',
    },
    hiddenByParent: 'এটা শিক্ষার্থীরা দেখবে না: উপরের কোনো স্তর লুকানো বা আর্কাইভ করা',
    expand: 'নিচের অংশ দেখাও',
    collapse: 'নিচের অংশ লুকাও',
    actions: '{name}-এর কাজ',
    moveUp: 'উপরে নাও',
    moveDown: 'নিচে নাও',
    drag: 'টেনে ক্রম বদলাও',
    rename: 'নাম বদলাও',
    renameSave: 'নাম সেভ করো',
    edit: 'সম্পাদনা করো',
    nameBn: 'নাম (বাংলা)',
    nameEn: 'নাম (ইংরেজি)',
    mapped: '{n}টি প্রশ্ন ম্যাপ করা', // DOC (OV-02 example)
    below: 'নিচে {n}টি',
    current: 'চলমান',
    groups: 'গ্রুপ',
    compulsory: 'আবশ্যিক',
    inGroup: 'এই গ্রুপে আছে',
    saved: 'সেভ হয়েছে',
    archivedDone: 'আর্কাইভ হয়েছে',
    dialogs: {
      createTitle: 'নতুন {kind}',
      editTitle: '{kind} সম্পাদনা',
      code: 'কোড',
      codeHelper: 'শুধু বড় হাতের ইংরেজি অক্ষর, সংখ্যা ও _। পরে বদলানো যাবে না।',
      slug: 'ইউআরএল নাম',
      slugHelper: 'ছোট হাতের ইংরেজি শব্দ, মাঝে হাইফেন। পরে বদলানো যাবে না।',
      locked: 'তৈরির পরে বদলানো যায় না',
      paperNo: 'পত্র নম্বর (০ = একক পত্র)',
      chapterNo: 'অধ্যায় নম্বর',
      freePreview: 'ফ্রি প্রিভিউ (শতাংশ)', // DRAFT (P2-S10a)
      freePreviewHelper:
        'অতিথি ও ফ্রি শিক্ষার্থী এই অধ্যায়ের কত শতাংশ প্রশ্ন দেখবে (০–১০০)। ১০০ দিলে পুরো অধ্যায় ফ্রি। ফাঁকা রাখলে সেটিংসের সাধারণ মান প্রযোজ্য।', // DRAFT
      from: 'কার্যকর শুরুর বছর',
      to: 'কার্যকর শেষ বছর (ফাঁকা = চলমান)',
      save: 'সেভ করো', // DOC (OV-01 primary)
      saving: 'সেভ হচ্ছে…',
      dirty: 'কিছু পরিবর্তন সেভ করা হয়নি। সেভ না করেই বন্ধ করবে?',
      keepEditing: 'এডিট চালিয়ে যাও',
      discard: 'সেভ না করেই বন্ধ করো',
      errRequired: 'এটা পূরণ করো',
      errInvalid: 'এই মানটা চলবে না',
      errSlugTaken: 'এখানে আরেকটার ইউআরএল নাম এটাই',
      errCodeTaken: 'এই কোড আগেই ব্যবহার হয়েছে',
      errNumberTaken: 'এখানে এই নম্বর আগেই আছে',
      errSingle: 'একটা বিষয়ে হয় একটা একক পত্র থাকে, নয়তো নম্বর দেওয়া পত্র। দুটোই নয়',
      errCurrent: 'আরেকটা সিলেবাস আগে থেকেই চলমান। আগে তার শেষ বছর দাও।',
      errGeneric: 'সেভ করা যায়নি। আবার চেষ্টা করো।',
      errAllBoards: 'সকল বোর্ড একত্রিত প্রশ্নপত্র ইমপোর্টে লাগে, তাই এটা আর্কাইভ করা যাবে না',
    },
    archive: {
      title: 'এটা আর্কাইভ করবে?',
      confirm: 'আর্কাইভ করো', // DOC (OV-02 destructive)
      body: 'শিক্ষার্থীরা আর {name} দেখবে না। কিছু মুছে যাবে না, পরে ফিরিয়ে আনতে পারবে।',
      below: 'নিচের {n}টি আইটেমও শিক্ষার্থীদের কাছ থেকে লুকানো থাকবে',
      sources: '{n}টি পরীক্ষার কাগজ এটা ব্যবহার করে',
      none: 'আর কিছুতে প্রভাব পড়বে না',
      loading: 'কী কী প্রভাব পড়বে দেখা হচ্ছে…',
    },
  },
  modelTestsAdmin: {
    title: 'মডেল টেস্ট', // DOC (ADM-23)
    description: 'সময় ঠিক করা মডেল টেস্ট বানাও, প্রকাশ করো আর বন্ধ করো', // DRAFT
    newButton: 'নতুন মডেল টেস্ট', // DOC (ADM-23)
    createTitle: 'নতুন মডেল টেস্ট', // DRAFT
    titleLabel: 'নাম', // DRAFT
    create: 'বানাও', // DRAFT
    creating: 'বানানো হচ্ছে…', // DRAFT
    empty: 'কোনো মডেল টেস্ট নেই', // DOC (ADM-23)
    loading: 'মডেল টেস্ট আসছে…', // DRAFT
    failed: 'মডেল টেস্টের তালিকা আনা যায়নি', // DRAFT
    reference: 'রেফারেন্স', // DRAFT (K.8)
    more: 'আরও দেখাও', // DRAFT
    status: { DRAFT: 'খসড়া', PUBLISHED: 'প্রকাশিত', CLOSED: 'বন্ধ', ARCHIVED: 'আর্কাইভ' }, // DRAFT
    ranked: 'র‍্যাঙ্কড', // DOC (ADM-23 mock)
    premium: 'প্রিমিয়াম', // DRAFT
    questionsCount: '{n}টি প্রশ্ন', // DRAFT
    attemptsCount: '{n}টি চেষ্টা', // DRAFT
    anytime: 'যেকোনো সময়', // DRAFT
    windowRange: '{from} – {to}', // DRAFT
    windowFrom: '{from} থেকে', // DRAFT
    windowUntil: '{to} পর্যন্ত', // DRAFT
    open: 'খোলো', // DRAFT
    editor: {
      back: 'সব মডেল টেস্ট', // DRAFT
      settings: 'সেটিংস', // DRAFT
      title: 'নাম', // DRAFT
      duration: 'সময় (মিনিট)', // DRAFT
      marks: 'প্রতি ঠিক উত্তরে নম্বর', // DRAFT
      negative: 'প্রতি ভুলে কাটা', // DRAFT
      windowStart: 'শুরুর সময়', // DRAFT
      windowEnd: 'শেষের সময়', // DRAFT
      windowHelper: 'ঢাকার সময়। ফাঁকা রাখলে যেকোনো সময়।', // DRAFT
      release: 'ফল প্রকাশের সময়', // DOC (ADM-24 mock)
      releaseHelper: 'এর আগে কেউ নম্বর, উত্তর বা ব্যাখ্যা দেখবে না। ফাঁকা রাখলে জমা দিলেই দেখাবে।', // DRAFT
      maxAttempts: 'সর্বোচ্চ কতবার দেওয়া যাবে', // DRAFT
      ranked: 'র‍্যাঙ্কড (সময় কড়াকড়ি)', // DRAFT
      rankedHelper: 'সময় শেষের পর সার্ভারে পৌঁছানো উত্তর গণনা হবে না।', // DOC (G.8)
      shuffleQuestions: 'প্রশ্নের ক্রম এলোমেলো', // DRAFT
      shuffleOptions: 'অপশনের ক্রম এলোমেলো', // DRAFT
      premium: 'প্রিমিয়াম মডেল টেস্ট', // DRAFT
      premiumHelper: 'এখন শুধু ব্যাজ দেখায়; প্রিমিয়াম না থাকলে আটকানো হবে প্ল্যান চালু হলে।', // DRAFT [LD-PENDING P2-S8]
      save: 'সেভ করো', // DRAFT
      saving: 'সেভ হচ্ছে…', // DRAFT
      saved: 'সেভ হয়েছে', // DRAFT
      locked: 'প্রকাশের পর সেটিংস আর বদলানো যায় না।', // DRAFT
      questionsTitle: 'প্রশ্ন', // DRAFT
      addQuestions: 'প্রশ্ন যোগ করো', // DOC (ADM-24)
      noQuestions: 'এখনো কোনো প্রশ্ন নেই', // DOC (ADM-24)
      remove: 'সরাও', // DRAFT
      moveUp: 'উপরে', // DRAFT
      moveDown: 'নিচে', // DRAFT
      examOnly: 'শুধু পরীক্ষার', // DRAFT
      block: 'প্যাসেজ ব্লক', // DRAFT
      version: 'সংস্করণ {n}', // DRAFT
      outdated: 'নতুন সংস্করণ আছে — প্রকাশের সময় নতুনটি বসবে', // DRAFT (G.1)
      ineligible: 'এই প্রশ্ন আর পরীক্ষার যোগ্য নয়', // DRAFT
      publish: 'প্রকাশ করো', // DOC (ADM-24)
      close: 'বন্ধ করো', // DRAFT
      archive: 'আর্কাইভ করো', // DRAFT
      attempts: '{n}টি চেষ্টা হয়েছে', // DRAFT
      confirmDiscard: 'সেভ না করা বদল আছে', // DRAFT
    },
    picker: {
      title: 'প্রশ্ন যোগ করো', // DOC (OV-42)
      search: 'খোঁজো', // DRAFT
      searchPlaceholder: 'কোড বা প্রশ্নের লেখা', // DRAFT
      subject: 'বিষয়', // DRAFT
      paper: 'পত্র', // DRAFT
      chapter: 'অধ্যায়', // DRAFT
      topic: 'টাইপ', // founder rule (P2-S3)
      all: 'সব', // DRAFT
      scopeLabel: 'কোন প্রশ্ন', // DRAFT
      scope: { any: 'সব যোগ্য প্রশ্ন', only: 'শুধু পরীক্ষার (examOnly)', exclude: 'শুধু সবার জন্য খোলা' }, // DRAFT
      add: 'যোগ করো', // DRAFT
      added: 'যোগ হয়েছে', // DRAFT
      blockNote: '{n}টি প্রশ্নের প্যাসেজ — পুরোটা একসাথে যোগ হবে', // DOC (OV-42)
      empty: 'এই ফিল্টারে কোনো যোগ্য প্রশ্ন নেই', // DRAFT
      loading: 'প্রশ্ন আসছে…', // DRAFT
      failed: 'প্রশ্ন আনা যায়নি', // DRAFT
      more: 'আরও দেখাও', // DRAFT
      done: 'শেষ', // DRAFT
    },
    publishDialog: {
      title: 'মডেল টেস্ট প্রকাশ করবে?', // DOC (OV-43)
      body: 'প্রকাশ করলে প্রশ্নের তালিকা আর প্রতিটি প্রশ্নের সংস্করণ আটকে যাবে। পরে বদলানো যাবে না।', // DRAFT
      questions: 'প্রশ্ন', // DRAFT
      duration: 'সময়', // DRAFT
      window: 'সময়সীমা', // DRAFT
      ranked: 'র‍্যাঙ্কড', // DRAFT
      release: 'ফল প্রকাশ', // DRAFT
      yes: 'হ্যাঁ', // DRAFT
      no: 'না', // DRAFT
      immediately: 'জমা দিলেই', // DRAFT
      repinNote: '{n}টি প্রশ্নের নতুন সংস্করণ বসবে', // DRAFT
      confirm: 'প্রকাশ করো', // DOC (OV-43)
      working: 'প্রকাশ হচ্ছে…', // DRAFT
    },
    errors: {
      forbidden: 'এই কাজের অনুমতি নেই', // DRAFT
      not_found: 'মডেল টেস্ট পাওয়া যায়নি', // DRAFT
      invalid: 'তথ্য ঠিক নেই — আবার দেখো', // DRAFT
      not_draft: 'প্রকাশের পর এটা বদলানো যায় না', // DRAFT
      bad_transition: 'এই অবস্থা থেকে এটা করা যায় না', // DRAFT
      no_questions: 'অন্তত একটা প্রশ্ন লাগবে', // DRAFT
      bad_window: 'সময়সীমা ঠিক নেই — শেষ সময় শুরুর পরে আর ভবিষ্যতে হতে হবে', // DRAFT
      ineligible: 'এই প্রশ্নগুলো পরীক্ষার যোগ্য নয়: {codes}', // DRAFT
      block_incomplete: 'প্যাসেজের সব প্রশ্ন যোগ্য নয়: {codes}', // DRAFT
      too_many: 'এক পরীক্ষায় এর বেশি প্রশ্ন রাখা যায় না', // DRAFT [LD-PENDING]
      failed: 'কাজটা হয়নি। আবার চেষ্টা করো।', // DRAFT
      offline: 'অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো', // DOC (ADM-23/24)
    },
  },
  reportsAdmin: {
    title: 'রিপোর্ট', // DRAFT (ADM-14)
    empty: 'কোনো খোলা রিপোর্ট নেই', // DOC (ADM-14)
    loading: 'রিপোর্ট আসছে', // DRAFT
    failed: 'রিপোর্টগুলো আনা যায়নি।', // DRAFT
    more: 'আরও দেখাও', // DRAFT
    count: '{n}টি প্রশ্নে খোলা রিপোর্ট আছে', // DRAFT
    reporters: '{n} জন রিপোর্ট করেছে', // DOC (ADM-14 mock)
    signedIn: '{n} জন সাইন-ইন করা', // DRAFT
    hours: '{n} ঘণ্টা', // DOC (ADM-14 mock)
    overdue: 'বিলম্বিত', // DOC (ADM-14 mock)
    moreReports: 'আরও {n}টি রিপোর্ট আছে', // DRAFT
    version: 'সংস্করণ {n}', // DRAFT
    currentVersion: 'এখন সংস্করণ {n}', // DRAFT
    noComment: 'মন্তব্য নেই', // DRAFT
    reporter: { student: 'শিক্ষার্থী', guest: 'অতিথি' }, // DRAFT
    status: { OPEN: 'খোলা', IN_REVIEW: 'দেখা হচ্ছে' }, // DRAFT
    actions: {
      open: 'প্রশ্ন খোলো', // DRAFT (editor arrives in P2-S9)
      inReview: 'দেখছি', // DRAFT
      fixed: 'ঠিক করা হয়েছে', // DRAFT
      notMistake: 'ভুল নয়', // DOC (J.8 "Not a mistake")
      duplicate: 'ডুপ্লিকেট', // DOC (J.8)
      hide: 'লুকাও', // DOC (ADM-14 / OV-35)
    },
    resolve: {
      fixedTitle: 'রিপোর্টগুলো ঠিক হিসেবে বন্ধ করবে?', // DRAFT
      notMistakeTitle: 'এটা ভুল নয়', // DRAFT (OV-34)
      duplicateTitle: 'এটা ডুপ্লিকেট', // DRAFT (OV-34)
      fixedBody: 'এই প্রশ্নের সব খোলা রিপোর্ট "ঠিক করা হয়েছে" হবে এবং রিপোর্টকারী নিজের তালিকায় দেখবে।', // DRAFT
      reasonBody: 'এই প্রশ্নের সব খোলা রিপোর্ট বন্ধ হবে। কারণটা রিপোর্টকারী নিজের তালিকায় দেখবে।', // DRAFT
      reasonLabel: 'কারণ (রিপোর্টকারী দেখবে)', // DOC (OV-34)
      noteLabel: 'নোট (ঐচ্ছিক, রিপোর্টকারী দেখবে)', // DRAFT
      reasonRequired: 'কারণ লিখতে হবে', // DRAFT
      confirm: 'নিশ্চিত করো', // DOC (OV-34)
      cancel: 'বাদ দাও', // DRAFT
      count: '{n}', // DRAFT
    },
    hide: {
      title: 'প্রশ্নটি লুকাবে?', // DRAFT (OV-35)
      body: 'প্রশ্নটি এখনই শিক্ষার্থীদের কাছ থেকে লুকানো হবে (পর্যালোচনার অপেক্ষায়)। কিছু মুছবে না; পরে আবার প্রকাশ করা যাবে।', // DRAFT
      noteLabel: 'নোট (ঐচ্ছিক)', // DRAFT
      confirm: 'লুকাও', // DOC (OV-35 destructive)
    },
    toast: {
      done: 'হয়ে গেছে', // DRAFT
      nothing: 'এই প্রশ্নে আর খোলা রিপোর্ট নেই', // DRAFT
      forbidden: 'এটা করার অনুমতি তোমার নেই', // DRAFT
      notFound: 'প্রশ্নটি পাওয়া যায়নি', // DRAFT
      notPublished: 'প্রশ্নটি এখন প্রকাশিত নেই', // DRAFT
      failed: 'কাজটা হয়নি। আবার চেষ্টা করো।', // DRAFT
    },
  },
  examBodies: {
    title: 'পরীক্ষা বোর্ড',
    add: 'নতুন বোর্ড/বিশ্ববিদ্যালয়', // DOC (ADM-03 primary)
    createTitle: 'নতুন পরীক্ষা সংস্থা',
    editTitle: 'পরীক্ষা সংস্থা সম্পাদনা',
    type: 'ধরন',
    types: {
      EDUCATION_BOARD: 'শিক্ষা বোর্ড',
      UNIVERSITY: 'বিশ্ববিদ্যালয়',
      INSTITUTION: 'প্রতিষ্ঠান',
      PLATFORM: 'প্ল্যাটফর্ম',
    },
    columns: {
      name: 'নাম',
      code: 'কোড',
      type: 'ধরন',
      status: 'অবস্থা',
      actions: 'কাজ',
    },
    papers: '{n}টি কাগজ',
    archive: 'আর্কাইভ',
    archiveBlocked: 'আর্কাইভ করা যাবে না: একত্রিত প্রশ্নপত্র ইমপোর্ট এর উপর নির্ভর করে',
    restore: 'আবার চালু করো',
  },
  imports: {
    title: 'ইমপোর্ট',
    newTitle: 'নতুন ইমপোর্ট',
    historyTitle: 'ইমপোর্টের ইতিহাস',
    newImport: 'নতুন ইমপোর্ট', // DOC (ADM-05 primary)
    historyEmpty: 'এখনো কোনো ইমপোর্ট হয়নি', // DOC (ADM-05 empty)
    modes: {
      CREATE_ONLY: 'শুধু নতুন প্রশ্ন',
      UPSERT: 'নতুন প্রশ্ন + বদলানো প্রশ্ন',
    },
    modeHelp: {
      CREATE_ONLY: 'আগে থেকে থাকা প্রশ্নে হাত পড়বে না।',
      UPSERT: 'আগের প্রশ্ন বদলালে নতুন সংস্করণ হবে। পুরনোটা থেকে যাবে।',
    },
    modeLabel: 'কীভাবে ইমপোর্ট হবে',
    codes: {
      KATEX_PARSE: 'সূত্রে ভুল',
      MHCHEM_PARSE: 'রসায়নের সূত্রে ভুল',
      REQUIRED_FIELD: 'দরকারি তথ্য নেই',
      UNKNOWN_FIELD: 'অচেনা ঘর আছে',
      IMPORT_KEY_FORMAT: 'ইমপোর্ট কী-এর ফরম্যাট ভুল',
      IMPORT_KEY_DUPLICATE_IN_FILE: 'একই ইমপোর্ট কী দুইবার',
      SCHEMA_INVALID: 'ফরম্যাট ঠিক নেই',
      BOARD_SET_NOT_ALLOWED: 'বোর্ড পরীক্ষায় সেট দেওয়া যাবে না',
      TRIAGE_RED: 'যাচাইয়ে লাল চিহ্ন',
      BIJOY_DETECTED: 'বিজয় (ANSI) লেখা পাওয়া গেছে',
      OPTION_DUPLICATE: 'দুটি অপশন একই',
      OPTION_NOTES_LENGTH: 'অপশনের নোটের সংখ্যা মেলেনি',
      UNCONFIRMED_AI_KEY: 'উত্তর কেউ মিলিয়ে দেখেনি',
      CQ_LABEL_ORDER: 'সৃজনশীল প্রশ্নের ক-খ-গ-ঘ ক্রম ভুল',
      ANSWER_OUT_OF_RANGE: 'উত্তরের নম্বর অপশনের বাইরে',
      ASSET_MISSING: 'ছবি পাওয়া যায়নি',
      STIMULUS_MISSING: 'অনুচ্ছেদ পাওয়া যায়নি',
      STIMULUS_ORDER: 'অনুচ্ছেদের ক্রম ভুল',
      UNKNOWN_SUBJECT: 'বিষয় মেলেনি',
      UNKNOWN_PAPER: 'পত্র মেলেনি',
      UNKNOWN_CHAPTER: 'অধ্যায় মেলেনি',
      UNKNOWN_TOPIC: 'টপিক মেলেনি',
      UNKNOWN_BODY: 'বোর্ড মেলেনি',
      CHAPTER_ARCHIVED: 'অধ্যায় আর্কাইভ করা',
      APPEARANCE_SLOT_TAKEN: 'এই প্রশ্ন নম্বর আগে থেকেই নেওয়া',
      KEY_EXISTS_CONTENT_DIFFERS: 'কী আছে কিন্তু লেখা আলাদা',
      CHANGE_NOTE_REQUIRED: 'বদলের নোট লাগবে',
      TYPE_CHANGE_NOT_ALLOWED: 'প্রশ্নের ধরন বদলানো যায় না',
      HELD_DUPLICATE: 'আগের প্রশ্নের সাথে মিল',
      COMMIT_FAILED: 'সেভ করা যায়নি',
    },
    status: {
      VALIDATING: 'যাচাই চলছে',
      VALIDATED: 'সেভের অপেক্ষায়',
      COMMITTING: 'সেভ হচ্ছে',
      COMMITTED: 'সেভ হয়েছে',
      PARTIAL: 'কিছু সেভ হয়নি',
      FAILED: 'সেভ হয়নি',
      ROLLED_BACK: 'ফেরত নেওয়া হয়েছে',
      DISCARDED: 'বাদ দেওয়া হয়েছে',
    },
    actions: {
      CREATE: 'নতুন',
      NEW_VERSION: 'নতুন সংস্করণ',
      SKIP_IDENTICAL: 'অপরিবর্তিত',
      METADATA_ONLY: 'শুধু তথ্য বদল',
      ERROR: 'ভুল',
      HELD_DUPLICATE: 'মিল পাওয়া গেছে',
    },
    decisions: {
      SAME_ADD_APPEARANCE: 'একই প্রশ্ন — appearance যোগ করো', // DOC (OV-04)
      VARIANT: 'ভ্যারিয়েশন', // DOC (OV-04)
      DIFFERENT: 'আলাদা', // DOC (OV-04)
    },
    decisionHelp: {
      SAME_ADD_APPEARANCE: 'নতুন প্রশ্ন হবে না। শুধু এই পরীক্ষার তথ্য আগের প্রশ্নে জুড়বে।',
      VARIANT: 'নতুন প্রশ্ন হবে, আগেরটার ভ্যারিয়েশন হিসেবে।',
      DIFFERENT: 'নতুন, আলাদা প্রশ্ন হবে। কেন আলাদা, লিখে দিতে হবে।',
    },
    decisionShort: {
      SAME_ADD_APPEARANCE: 'একই প্রশ্ন',
      VARIANT: 'ভ্যারিয়েশন',
      DIFFERENT: 'আলাদা',
    },
    steps: {
      aria: 'ইমপোর্টের ধাপ',
      step: 'ধাপ {n}/{total}',
      file: 'ফাইল',
      check: 'যাচাই',
      review: 'দেখে নাও',
      save: 'সেভ',
    },
    upload: {
      drop: 'ফাইলটা এখানে ছাড়ো',
      choose: 'ফাইল বাছাই করো',
      hint: 'JSON অথবা ZIP ফাইল, ২০ MB পর্যন্ত',
      errors: {
        BAD_ORIGIN: 'এখান থেকে আপলোড করা যায়নি। পাতাটা আবার খুলে চেষ্টা করো।',
        NOT_JSON: 'ফাইলটা পড়া যায়নি। JSON ঠিক আছে কিনা দেখো।',
        TOO_MANY_WAITING: 'এখন তিনটা ফাইল যাচাইয়ের অপেক্ষায় আছে। একটু পরে আবার চেষ্টা করো।',
        PACKAGE_INVALID: 'ZIP ফাইলটা পড়া যায়নি বা ভেতরে ভুল আছে।',
        RECORDS_MISSING: 'ZIP এর ভেতরে records.json নেই।',
        MANIFEST_MISSING: 'ZIP এর ভেতরে manifest.json নেই।',
        ASSET_TOO_LARGE: 'ZIP এর একটা ছবি ২ MB এর চেয়ে বড়।',
        PACKAGE_TOO_LARGE: 'ZIP খুব বড়। ছবি মিলিয়ে ২২০ MB এর বেশি নেওয়া যায় না।',
        NETWORK: 'আপলোড হয়নি। নেট দেখে আবার চেষ্টা করো।',
        INTERNAL: 'আপলোড হয়নি। একটু পরে আবার চেষ্টা করো।',
      },
      picked: 'বাছাই করা ফাইল',
      change: 'অন্য ফাইল',
      validate: 'যাচাই করো', // DOC (ADM-04 primary)
      same: 'এই ফাইল আগেই ইমপোর্ট হয়েছে ({when})। চাইলে আবার ইমপোর্ট করতে পারো।',
    },
    validating: {
      title: 'ফাইল যাচাই হচ্ছে',
      progress: '{done}/{total}টি প্রশ্ন দেখা হয়েছে',
      note: 'এই পাতা বন্ধ করলেও কাজ চলতে থাকবে। ইমপোর্টের ইতিহাস থেকে ফিরে আসতে পারবে।',
    },
    fileError: {
      title: 'ফাইলটা নেওয়া যায়নি',
      fix: 'ফাইল ঠিক করে আবার বাছাই করো।',
      SCHEMA_VERSION: 'ফাইলের ফরম্যাটের সংস্করণ এই সিস্টেম নেয় না। ফরম্যাট সংস্করণ ১.০ লাগবে।',
      TOO_LARGE: 'ফাইলটা ২০ MB এর চেয়ে বড়। ভাগ করে আলাদা আলাদা ইমপোর্ট করো।',
      ASSET_HASH_MISMATCH: 'ZIP এর ভেতরের একটা ছবি তালিকার সাথে মেলেনি। ZIP আবার বানাও।',
    },
    review: {
      title: 'ফাইলটা দেখা হয়েছে',
      willSave: '{n}টি প্রশ্ন সেভ হবে',
      nothingToSave: 'সেভ করার মতো কিছু নেই',
      errorsNote: 'ভুল আছে {n}টিতে। এগুলো বাদ থাকবে, বাকিগুলো সেভ হবে।',
      heldNote: 'সিদ্ধান্ত বাকি {n}টিতে। না নিলে এগুলো সেভ হবে না।',
      attention: 'যেগুলো দেখা দরকার',
      allGood: 'সব ঠিক আছে। কিছু দেখার দরকার নেই।',
      look: 'দেখো',
      commit: 'কমিট করো', // DOC (ADM-04 primary)
      discard: 'বাদ দাও',
      row: 'প্রশ্ন {n}',
    },
    committing: {
      title: 'প্রশ্ন সেভ হচ্ছে',
      progress: '{done}/{total}টি সেভ হয়েছে',
      note: 'সেভ চলার সময় পাতা বন্ধ করা যাবে। শেষ হলে ইতিহাসে দেখতে পাবে।',
    },
    committed: {
      title: 'ইমপোর্ট শেষ',
      body: '{n}টি প্রশ্ন সেভ হয়েছে।',
      report: 'রিপোর্ট দেখো',
      another: 'আরেকটা ইমপোর্ট',
    },
    counts: {
      created: '{n}টি নতুন',
      versions: '{n}টি নতুন সংস্করণ',
      errors: '{n}টি ভুল',
      held: '{n}টি সিদ্ধান্ত বাকি',
      none: 'কিছুই বদলায়নি',
    },
    history: {
      columns: {
        file: 'ফাইল',
        mode: 'ধরন',
        status: 'অবস্থা',
        result: 'ফলাফল',
        by: 'কে করেছে',
        at: 'কখন',
      },
      more: 'আরও দেখো',
      open: 'দেখো',
      pending: 'এখনো সেভ হয়নি',
    },
    report: {
      title: 'ইমপোর্টের রিপোর্ট',
      back: 'ইতিহাসে ফিরে যাও',
      by: '{name} করেছে',
      rows: 'সারি',
      codeFilter: 'ভুলের ধরন',
      more: 'আরও সারি দেখো',
      filterAll: 'সব',
      filterLabel: 'সারি বাছাই',
      noRows: 'এই বাছাইয়ে কোনো সারি নেই',
      downloadFailed: 'ভুল সারি ডাউনলোড', // DOC (ADM-06 primary)
      rollback: 'রোলব্যাক', // DOC (ADM-06 destructive)
      rolledBackNote: 'এই ইমপোর্ট ফেরত নেওয়া হয়েছে। এর প্রশ্ন আর বাকি নেই।',
      rollbackUnavailable: 'ফেরত নেওয়ার আগে সেভ শেষ হতে হবে',
      errorsHelp: 'ভুল সারি ঠিক করে নতুন ফাইল হিসেবে আবার ইমপোর্ট করো।',
      field: 'জায়গা',
      noMessages: 'কোনো সমস্যা নেই',
    },
    actionErrors: {
      invalid: 'কিছু একটা ঠিক নেই। পাতাটা আবার খুলে চেষ্টা করো।',
      not_found: 'ইমপোর্টটা পাওয়া যায়নি।',
      wrong_status: 'ইমপোর্টের অবস্থা বদলে গেছে। পাতাটা নতুন করে খোলো।',
      reason_required: 'কেন আলাদা, লিখে দাও',
      name_mismatch: 'ফাইলের নামটা মেলেনি',
      generic: 'হয়নি। একটু পরে আবার চেষ্টা করো।',
    },
    drawer: {
      title: 'প্রশ্ন {n}',
      messages: 'কী সমস্যা',
      question: 'ফাইলের প্রশ্ন',
      existing: 'আগে থেকে থাকা প্রশ্ন',
      openQuestion: '{code} প্রশ্নটি দেখো', // draft
      compare: 'এটা আগের একটা প্রশ্নের সাথে মিলে যাচ্ছে। কী করবে?',
      reasonLabel: 'কেন আলাদা?',
      reasonHelp: 'এক-দুই লাইনে লেখো। পরে দেখলে বোঝা যাবে।',
      reasonRequired: 'কেন আলাদা, লিখে দাও',
      save: 'সিদ্ধান্ত সেভ করো',
      saving: 'সেভ হচ্ছে…',
      readOnlyError: 'এই সারি ঠিক না করে সেভ করা যাবে না। ফাইলে ঠিক করে আবার আপলোড করো।',
      loading: 'প্রশ্নটা আনা হচ্ছে…',
      optionN: 'অপশন {n}',
    },
    rollbackDialog: {
      title: 'রোলব্যাক করবে?',
      intro: 'এই ইমপোর্ট ফেরত নিলে যা হবে:',
      delete: '{n}টি প্রশ্ন মুছে যাবে',
      deleteHelp: 'শুধু এই ফাইলে এসেছিল, আর কোথাও ব্যবহার হয়নি।',
      archive: '{n}টি প্রশ্ন আর্কাইভ হবে',
      archiveHelp: 'অন্য জায়গায় ব্যবহার হয়েছে, তাই মোছা যাবে না। শিক্ষার্থীরা আর দেখবে না।',
      versions: '{n}টি নতুন সংস্করণ সরে যাবে',
      versionsHelp: 'আগের সংস্করণ যেমন ছিল তেমনই থাকবে।',
      untouched: '{n}টি সারিতে কিছু বদলাবে না',
      nothingDeleted: 'কিছু মুছবে না — সব আর্কাইভ হবে', // DOC (OV-05 empty)
      typeName: 'নিশ্চিত করতে ফাইলের নাম লেখো',
      confirm: 'রোলব্যাক নিশ্চিত করো', // DOC (OV-05 destructive)
      working: 'ফেরত নেওয়া হচ্ছে…',
      loading: 'কী কী বদলাবে দেখা হচ্ছে…',
      done: 'ফেরত নেওয়া হয়েছে',
      doneBody: 'ইমপোর্টের অবস্থা এখন “ফেরত নেওয়া হয়েছে”।',
      close: 'ঠিক আছে',
    },
  },
  // ADM-07 / ADM-08 (P1-S8): strings without a DOC mark are drafts awaiting founder review.
  questions: {
    listTitle: 'প্রশ্ন', // DOC (nav)
    empty: 'এই ফিল্টারে কোনো প্রশ্ন নেই', // DOC (ADM-07)
    emptyAll: 'এখনো কোনো প্রশ্ন ইমপোর্ট হয়নি।',
    goImport: 'ইমপোর্টে যাও',
    needsChapter: 'অধ্যায় নেই', // DOC (B.1 criterion 3)
    more: 'আরও দেখাও', // DOC (L.3 cursor button)
    filters: {
      title: 'ফিল্টার',
      subject: 'বিষয়',
      paper: 'পত্র',
      chapter: 'অধ্যায়',
      triage: 'ট্রায়াজ',
      type: 'ধরন',
      all: 'সব',
      apply: 'ফিল্টার করো',
      clear: 'ফিল্টার মুছে দাও',
    },
    type: { MCQ: 'বহুনির্বাচনি', CQ: 'সৃজনশীল' },
    status: {
      DRAFT: 'খসড়া',
      PUBLISHED: 'প্রকাশিত', // DOC (ADM-07 mock)
      HIDDEN_PENDING_REVIEW: 'পর্যালোচনার অপেক্ষায়',
      ARCHIVED: 'আর্কাইভ',
    },
    triage: { GREEN: 'GREEN', YELLOW: 'YELLOW', RED: 'RED', NOT_RUN: 'চালানো হয়নি' },
    columns: {
      code: 'কোড',
      stem: 'প্রশ্ন',
      type: 'ধরন',
      chapter: 'অধ্যায়',
      status: 'অবস্থা',
      triage: 'ট্রায়াজ',
    },
    badges: {
      sample: 'নমুনা',
      examOnly: 'শুধু পরীক্ষার জন্য',
      allBoards: 'সকল বোর্ড', // DOC (§4.3)
      shortSyllabus: 'সংক্ষিপ্ত সিলেবাস', // DOC (§4.3)
    },
    preview: {
      title: 'প্রশ্নের প্রিভিউ',
      back: 'প্রশ্নের তালিকায় ফিরে যাও',
      version: 'সংস্করণ {n}',
      widthLabel: 'প্রিভিউর প্রস্থ',
      width360: '৩৬০',
      width390: '৩৯০',
      widthFull: 'পুরো প্রস্থ',
      editedAfterExam: 'পরীক্ষার পরে সংশোধিত', // DOC (§4.3)
      viewPrinted: 'ছাপা অবস্থায় দেখো', // DOC (§4.3)
      backToCurrent: 'বর্তমান সংস্করণে ফেরো',
      viewingPrinted: 'ছাপা সংস্করণ {n} দেখছ।',
      viewingOld: 'পুরনো সংস্করণ {n} দেখছ।',
      sampleBanner: 'এটা নমুনা প্রশ্ন। উত্তর ও ব্যাখ্যা যাচাই করা হয়নি।',
      unverifiedBanner: 'এই প্রশ্ন এখনো যাচাই করা হয়নি।',
      renderIssue: 'এই অংশে সূত্র দেখানো যায়নি',
      renderIssueField: 'অংশ',
      renderIssueSource: 'সূত্র',
      correct: 'সঠিক উত্তর', // DOC (§4.4.1)
      explanation: 'ব্যাখ্যা',
      concept: 'ধারণা',
      reasoning: 'যুক্তি',
      misconception: 'ভুল ধারণা',
      whyWrong: 'অন্যগুলো কেন ভুল', // DOC (§4.4.1)
      noExplanation: 'এই প্রশ্নে ব্যাখ্যা নেই।',
      stimulus: 'উদ্দীপক',
      stimulusLead: 'উদ্দীপকটি পড়ে প্রশ্নগুলোর উত্তর দাও (প্রশ্ন {from}–{to})', // DOC (§4.4.2)
      answer: 'উত্তর',
      marks: '{n} নম্বর',
      level: {
        KNOWLEDGE: 'জ্ঞান',
        COMPREHENSION: 'অনুধাবন',
        APPLICATION: 'প্রয়োগ',
        HIGHER_ABILITY: 'উচ্চতর দক্ষতা',
      },
      cq: { KA: 'ক', KHA: 'খ', GA: 'গ', GHA: 'ঘ' },
      scrollMath: 'গণিতের সূত্র, পাশে স্ক্রল করো', // DOC (§2.6)
      scrollTable: 'সারণি, পাশে স্ক্রল করো',
      meta: {
        title: 'তথ্য',
        versions: 'সংস্করণ',
        current: 'বর্তমান',
        view: 'দেখো',
        mappings: 'অধ্যায়',
        appearances: 'কোথায় এসেছে', // DOC (§4.4.1)
        family: 'ভ্যারিয়েশন',
        familyThis: 'এই প্রশ্ন',
        rights: 'অধিকার ও সূত্র',
        triage: 'ট্রায়াজ',
        verification: 'যাচাই',
        none: 'নেই',
        noMapping: 'এই প্রশ্ন কোনো অধ্যায়ে নেই',
        primary: 'মূল',
        printedVersion: 'ছাপা সংস্করণ {n}',
        questionNo: 'প্রশ্ন {n}',
      },
      verifications: {
        UNVERIFIED: 'যাচাই হয়নি',
        AI_TRIAGED: 'এআই দেখেছে',
        HUMAN_CHECKED: 'মানুষ দেখেছে',
        VERIFIED: 'যাচাই করা',
      },
      loadingLabel: 'প্রিভিউ আসছে…',
    },
  },
  // Student shell, Home (PUB-01), question page (PUB-07), OV-09, OV-10. Keys avoid answer-field names on purpose:
  // these labels are serialized into public pages, and the N.7 leak test scans page data for such names.
  student: {
    nav: {
      label: 'মূল মেনু', // DRAFT (aria)
      home: 'হোম', // DOC (K.1)
      board: 'বোর্ড প্রশ্ন', // DOC (K.1)
      practice: 'অনুশীলন', // DOC (K.1)
      exams: 'পরীক্ষা', // DOC (K.1)
      me: 'আমি', // DOC (K.1)
    },
    topBar: {
      search: 'খুঁজো', // DRAFT (aria)
      back: 'পিছনে যাও', // DRAFT (aria)
      switchLang: 'ইংরেজিতে দেখো', // DRAFT (aria)
      langBn: 'বাংলা', // DOC (§3.2)
      langEn: 'EN', // DOC (§3.2)
    },
    home: {
      tagline: 'তোমার এইচএসসি প্রস্তুতির প্রশ্ন, অনুশীলন আর পরীক্ষা এক জায়গায়।', // = login.valueLine (Gate 1)
      boardsTitle: 'বোর্ড বেছে নাও', // DRAFT
      allBoards: 'সব বোর্ড', // DRAFT
      startTitle: 'কোথা থেকে শুরু করবে?', // DRAFT
      board: 'বোর্ড প্রশ্ন', // DOC (PUB-01)
      boardHint: 'বোর্ড আর সাল ধরে আগের বছরের প্রশ্ন', // DRAFT
      chapter: 'অধ্যায়ভিত্তিক অনুশীলন', // DOC (PUB-01)
      chapterHint: 'বিষয় আর অধ্যায় বেছে প্রশ্ন সমাধান করো', // DRAFT
      exams: 'পরীক্ষা', // DOC (K.1)
      examsHint: 'সময় ধরে MCQ পরীক্ষা দাও', // DRAFT
      mistakes: 'আমার ভুলগুলো', // DOC (PUB-01)
      mistakesHint: 'যেগুলো ভুল হয়েছিল, আবার ঝালিয়ে নাও', // DRAFT
    },
    question: {
      titleChapter: '{paper} · {chapter}', // founder-approved (P2-S1b review)
      titleBoard: '{board} {year} · {paper}', // founder-approved (P2-S1b review)
      boardName: '{body} বোর্ড', // founder-approved (P2-S1b review)
      subjectPaper: '{subject} {paper}', // founder-approved (P2-S1b review)
      titleMcq: 'বহুনির্বাচনি প্রশ্ন', // founder-approved (P2-S1b review)
      titleCq: 'সৃজনশীল প্রশ্ন', // founder-approved (P2-S1b review)
      codeRef: 'কোড: {code}', // founder-approved (P2-S1b review)
      breadcrumb: 'তুমি এখানে', // DRAFT (aria)
      boardYear: '{body} ’{yy}', // DOC (§4.3)
      boardCount: '{n} বার বোর্ডে এসেছে', // DOC (§4.3)
      whereTitle: 'কোথায় এসেছে', // DOC (§4.4.1)
      whereRow: '{body} {year} · প্রশ্ন {n}', // DOC (PUB-07 mock)
      siblingsTitle: 'একই উদ্দীপকের প্রশ্ন', // DRAFT
      siblingRow: 'প্রশ্ন {n}', // DRAFT
      thisOne: 'এই প্রশ্ন', // DRAFT
      reveal: 'উত্তর দেখো', // DOC (§6.2)
      tabsLabel: 'উত্তরের ব্যাখ্যা', // DRAFT (aria)
      tabWhy: 'ব্যাখ্যা', // DOC (§4.4.1)
      tabOthers: 'অন্যগুলো কেন ভুল', // DOC (§4.4.1)
      tabWhere: 'কোথায় এসেছে', // DOC (§4.4.1)
      whySoon: 'ব্যাখ্যা শীঘ্রই আসছে', // DOC (§6.2)
      aiNote: 'এই ব্যাখ্যা AI-এর সাহায্যে লেখা, আমাদের টিম যাচাই করেছে।', // founder-approved (Q14)
      inExam: 'এই প্রশ্নটা তোমার চলমান পরীক্ষায় আছে। আগে পরীক্ষাটা শেষ করো।', // DOC (§6.2)
      backToExam: 'পরীক্ষায় ফিরে যাও', // DOC (§4.4.1)
      needsNet: 'উত্তর দেখতে নেট লাগবে', // DOC (PUB-06)
      changed: 'প্রশ্নটা এইমাত্র আপডেট হয়েছে। পেজটা একটু রিফ্রেশ করে নাও।', // founder-approved
      loading: 'উত্তর আসছে…', // DRAFT (screen readers)
    },
    // Board Questions flow PUB-02…PUB-06 (P2-S1c) and the device-local recent chips (K.5).
    board: {
      chooserDescription: 'শিক্ষা বোর্ডের এইচএসসি প্রশ্ন, বোর্ড আর সাল ধরে।', // DRAFT (OG)
      recentTitle: 'সম্প্রতি দেখা', // DRAFT
      recentRow: '{body} {year} · {paper}', // DRAFT (§4.4.7 recent chip)
      chooseYear: 'সাল বেছে নাও', // DRAFT
      yearsDescription: '{board}: সাল ধরে এইচএসসি বোর্ড প্রশ্ন।', // DRAFT (OG)
      paperCount: '{n}টি পেপার', // DOC (PUB-03 mock)
      noYears: 'এই বোর্ডের প্রশ্ন এখনো যোগ হয়নি', // DOC (PUB-03)
      otherBoards: 'অন্য বোর্ড দেখো', // DOC (PUB-03)
      boardYear: '{board} {year}', // DRAFT (title)
      chooseSubject: 'বিষয় বেছে নাও', // DRAFT
      subjectsDescription: '{board} {year}: বিষয় ধরে এইচএসসি বোর্ড প্রশ্ন।', // DRAFT (OG)
      subjectPapers: '{n}টি পত্র', // DOC (PUB-04 mock)
      noSubjects: 'এই সালের প্রশ্ন এখনো যোগ হয়নি', // DRAFT
      otherYears: 'অন্য বছর দেখো', // DOC (PUB-06)
      choosePaper: 'পত্র বেছে নাও', // DRAFT
      papersDescription: '{board} {year} · {subject}: পত্র বেছে নাও।', // DRAFT (OG)
      notAdded: 'এখনো যোগ হয়নি', // DOC (PUB-05)
      sectionCount: '{section} {n}', // DOC (PUB-05 mock "MCQ ২৫ · CQ ৮")
      sectionsLabel: 'প্রশ্নের ধরন', // DRAFT (aria)
      section: { MCQ: 'MCQ', CQ: 'CQ', COMBINED: 'MCQ ও CQ' }, // DRAFT
      paperDescription: '{board} {year} · {paper} · {n}টি {section} — ব্যাখ্যাসহ অনুশীলন করো', // DOC (K.7)
      partial: '{total}টির মধ্যে {n}টি প্রশ্ন আছে', // DOC (§6.2)
      questionCount: '{n}টি প্রশ্ন', // DRAFT
      emptySection: 'এই পেপারের প্রশ্ন এখনো যোগ হয়নি', // DOC (PUB-06)
      questionNo: 'প্রশ্ন {n}', // DRAFT
      openQuestion: 'প্রশ্ন {n} আলাদা পাতায় দেখো', // DRAFT (aria)
      loadMore: 'আরও দেখাও', // DOC (L.3)
      jumpTitle: 'প্রশ্নে যাও', // DRAFT
      practice: 'এই পেপার অনুশীলন করো', // DOC (PUB-06)
      exam: 'পরীক্ষা হিসেবে দাও', // DOC (PUB-06)
      examSoon: 'পরীক্ষা শীঘ্রই চালু হবে', // DRAFT (P2-S6 not built yet)
    },
    hsc: {
      title: 'অধ্যায়ভিত্তিক প্রশ্ন', // DRAFT
      subjectsDescription: 'এইচএসসির বিষয়, পত্র, অধ্যায় আর টাইপ ধরে প্রশ্ন।', // DRAFT (OG)
      chooseSubject: 'বিষয় বেছে নাও', // DRAFT
      questionCount: '{n}টি প্রশ্ন', // DOC (PUB-08 mock)
      papersDescription: '{subject}: পত্র ধরে এইচএসসি প্রশ্ন।', // DRAFT (OG)
      choosePaper: 'পত্র বেছে নাও', // DRAFT
      notAdded: 'এখনো প্রশ্ন যোগ হয়নি', // DRAFT (C.2 empty line)
      chaptersDescription: '{paper}: অধ্যায় ধরে এইচএসসি প্রশ্ন।', // DRAFT (OG)
      chooseChapter: 'অধ্যায় বেছে নাও', // DRAFT
      chapterName: 'অধ্যায় {n}: {name}', // DOC (PUB-10 mock)
      chapterDescription: '{paper} · {chapter} · {n}টি প্রশ্ন — ব্যাখ্যাসহ অনুশীলন করো', // DRAFT (OG, as K.7)
      topicDescription: '{paper} · {chapter} · {topic} · {n}টি প্রশ্ন — ব্যাখ্যাসহ অনুশীলন করো', // DRAFT (OG)
      // Locked rule: a Topic is "টাইপ" in student copy. Numbers are never stored in names; ordered lists number by
      // position (topicNumbered), everywhere else shows the clean name (topicName, chips, badges, breadcrumbs).
      topicsTitle: 'টাইপ', // founder rule (P2-S3)
      topicName: 'টাইপ: {name}', // founder rule (P2-S3)
      topicNumbered: 'টাইপ {n} · {name}', // founder rule (P2-S3)
      emptyChapter: 'এই অধ্যায়ে এখনো প্রশ্ন যোগ হয়নি। শীঘ্রই আসছে।', // DOC (PUB-11, K.8)
      // P2-S10a: the free-preview wall of a chapter or topic list.
      locked: {
        title: 'আরও {n}টি প্রশ্ন প্রিমিয়ামে', // DRAFT
        body: 'এই অধ্যায়ের বাকি প্রশ্ন প্রিমিয়াম নিলে খুলবে। ওপরের প্রশ্নগুলো ফ্রি-ই থাকছে।', // DRAFT
        cta: 'প্রিমিয়াম দেখো', // DRAFT
      },
      otherChapters: 'অন্য অধ্যায় দেখো', // DOC (PUB-11)
      emptyTopic: 'এই টাইপে এখনো প্রশ্ন যোগ হয়নি।', // DRAFT (PUB-12)
      backToChapter: 'অধ্যায়ে ফিরে যাও', // DRAFT (PUB-12)
      openQuestion: 'প্রশ্নটা দেখো', // DRAFT
      practiceChapter: 'এই অধ্যায় অনুশীলন করো', // DOC (PUB-11)
      practiceTopic: 'এই টাইপ অনুশীলন করো', // DOC (PUB-12)
    },
    // Search PUB-13, overlay OV-07, filters OV-08 (P2-S3, PRD C.5, L.8).
    search: {
      title: 'খুঁজো', // DOC (K.1 top bar)
      inputLabel: 'প্রশ্ন খুঁজো', // DRAFT (aria)
      placeholder: 'যেমন: নিউটনের সূত্র, তাপ, pH', // DRAFT
      submit: 'খুঁজো', // DRAFT
      open: 'খোঁজার ঘর খোলো', // DRAFT (aria)
      close: 'বন্ধ করো', // DRAFT
      clearInput: 'লেখা মুছে ফেলো', // DRAFT (aria)
      recentTitle: 'সাম্প্রতিক খোঁজ', // DRAFT (OV-07)
      clearAll: 'সব মুছে ফেলো', // DOC (OV-07, PUB-13)
      inScope: 'শুধু এই পাতার মধ্যে খুঁজো', // DRAFT (OV-07 prefill)
      needsNet: 'খুঁজতে নেট লাগবে', // DRAFT (K.8)
      offline: 'তুমি অফলাইনে আছো। খুঁজতে নেট লাগবে।', // DRAFT (K.8)
      results: '{n}টি ফলাফল', // DRAFT
      resultsMore: '{n}+ ফলাফল', // DOC (C.5 "২০+")
      resultsLabel: 'খোঁজের ফলাফল', // DRAFT (aria)
      loading: 'খোঁজা হচ্ছে…', // DRAFT (screen readers)
      start: 'কী খুঁজতে চাও লেখো, অথবা ফিল্টার বেছে নাও।', // DRAFT
      empty: 'কিছু পাওয়া যায়নি। ফিল্টার কমিয়ে দেখো।', // DRAFT (PUB-13)
      rateLimited: 'অনেকবার খোঁজা হয়েছে। একটু পরে আবার খোঁজো।', // DRAFT (L.4)
      cardTitle: '{type} · {paper}', // DRAFT (result card; never the question code)
      moreBoards: '+{n}', // DRAFT
      errors: {
        TOO_SHORT: 'অন্তত ২টি অক্ষর লেখো।', // DRAFT (L.8)
        NO_LETTERS: 'শুধু সংখ্যা বা চিহ্ন দিয়ে খোঁজা যায় না। সঙ্গে একটা শব্দ লেখো, যেমন “১ম সূত্র”।', // DRAFT
        TOO_LONG: 'খোঁজার লেখাটা একটু ছোট করো।', // DRAFT
        NEEDS_SCOPE: '২ অক্ষরের খোঁজে আগে একটা বিষয় বা অধ্যায় বেছে নাও।', // DRAFT (L.8)
        NEEDS_QUERY: 'কিছু লেখো, অথবা একটা বিষয়, অধ্যায় বা বোর্ড বেছে নাও।', // DRAFT
        BAD_CURSOR: 'ফলাফল বদলে গেছে। আবার খোঁজো।', // DRAFT
        BAD_REQUEST: 'খোঁজার ঠিকানায় গোলমাল আছে। ফিল্টার মুছে আবার খোঁজো।', // DRAFT
      },
      filters: {
        title: 'ফিল্টার', // DOC (OV-08)
        open: 'ফিল্টার', // DOC (OV-08)
        openCount: 'ফিল্টার ({n})', // DRAFT
        active: 'চালু ফিল্টার', // DRAFT (aria)
        remove: '“{label}” ফিল্টার সরাও', // DRAFT (aria)
        subject: 'বিষয়', // DRAFT
        paper: 'পত্র', // DRAFT
        chapter: 'অধ্যায়', // DRAFT
        topic: 'টাইপ', // founder rule (P2-S3)
        type: 'প্রশ্নের ধরন', // DRAFT
        typeMcq: 'বহুনির্বাচনি', // DRAFT
        typeCq: 'সৃজনশীল', // DRAFT
        board: 'বোর্ড', // DRAFT
        yearFrom: 'সাল থেকে', // DRAFT
        yearTo: 'সাল পর্যন্ত', // DRAFT
        yearRange: '{from}–{to}', // DRAFT (pill)
        yearSince: '{year} থেকে', // DRAFT (pill)
        yearUntil: '{year} পর্যন্ত', // DRAFT (pill)
        has: 'বোর্ডে এসেছে এমন প্রশ্ন', // DRAFT
        my: 'আমার অবস্থা', // DRAFT
        myUnseen: 'এখনো করিনি', // DRAFT
        myWrong: 'ভুল করেছি', // DRAFT
        myBookmarked: 'বুকমার্ক করা', // DRAFT
        myLogin: 'নিজের অবস্থা ধরে খুঁজতে লগ ইন করো।', // DRAFT
        any: 'সব', // DRAFT
        apply: 'ফলাফল দেখাও', // DRAFT
        reset: 'সব মুছে ফেলো', // DOC (OV-08)
        searchChapter: 'এই অধ্যায়ে খুঁজো', // DRAFT (PUB-11)
        moreOnSearch: 'বোর্ড আর সাল ধরে বাছতে খোঁজার পাতায় যাও', // DRAFT (PUB-11)
      },
    },
    // Practice hub STU-01 and session STU-02 (P2-S2, PRD C.4).
    practice: {
      hubDescription: 'বিষয় আর অধ্যায় বেছে অনুশীলন শুরু করো।', // DRAFT
      quickTitle: 'দ্রুত শুরু', // DRAFT
      mistakes: 'আমার ভুলগুলো অনুশীলন', // DOC (STU-01)
      bookmarks: 'বুকমার্ক অনুশীলন', // DOC (STU-01)
      chooseSubject: 'বিষয় আর অধ্যায় বেছে নাও', // DRAFT
      noSubjects: 'এখনো কোনো বিষয় যোগ হয়নি', // DRAFT
      completion: 'তোমার {n}%', // DOC (PUB-09 mock)
      chaptersOf: '{paper}-এর অধ্যায়', // DRAFT (aria)
      noQuestions: 'এখনো প্রশ্ন যোগ হয়নি', // DRAFT (C.2 empty line)
      sessionTitle: 'অনুশীলন', // DOC (K.1)
      progress: '{i}/{n}', // DOC (STU-02 mock "৭/২০")
      progressLabel: 'প্রশ্ন {i}, মোট {n}টি', // DRAFT (aria)
      check: 'চেক করো', // DOC (STU-02)
      next: 'পরের প্রশ্ন', // DOC (STU-02)
      previous: 'আগের প্রশ্ন', // DRAFT
      finish: 'ফলাফল দেখো', // DRAFT
      chooseFirst: 'আগে একটা উত্তর বেছে নাও', // DRAFT
      correct: 'ঠিক হয়েছে!', // DRAFT
      wrong: 'হয়নি। সঠিক উত্তর {letter}', // DRAFT
      yourAnswer: 'তোমার উত্তর', // DRAFT
      needsNet: 'চেক করতে নেট লাগবে', // DOC (STU-02)
      loading: 'প্রশ্ন আসছে…', // DRAFT (screen readers)
      empty: 'এখানে এখনো অনুশীলনের প্রশ্ন যোগ হয়নি', // DRAFT
      backToSource: 'ফিরে যাও', // DRAFT
      summaryTitle: 'সেশন শেষ', // DRAFT
      summary: '{total}টির মধ্যে {n}টি ঠিক', // DOC (STU-02)
      restart: 'আবার শুরু করো', // DOC (STU-02)
      guestNote: 'লগ ইন না করে দিনে {n}টি প্রশ্ন অনুশীলন করা যায়।', // DRAFT (K.3)
      guestUsed: 'আজকের ফ্রি অনুশীলন শেষ। ফ্রি অ্যাকাউন্ট খুললে সীমা ছাড়াই অনুশীলন করো।', // DRAFT (K.3)
      reference: 'রেফারেন্স', // DRAFT (K.8)
      tabVariations: 'ভ্যারিয়েশন', // DRAFT (C.4 Variations tab)
      variationsTitle: 'একই ধরনের প্রশ্ন', // DRAFT
      variant: {
        EXACT_REPEAT: 'হুবহু আবার এসেছে', // DRAFT
        REWORDED: 'ভাষা বদলানো', // DRAFT
        OPTIONS_CHANGED: 'অপশন বদলানো', // DRAFT
        NUMBERS_CHANGED: 'সংখ্যা বদলানো', // DRAFT
        CONCEPT_SAME: 'একই ধারণা', // DRAFT
      },
      login: {
        title: 'ভুল আর বুকমার্ক অনুশীলন করতে লগ ইন করো', // DRAFT (OV-10)
        body: 'তোমার ভুল আর বুকমার্ক মনে রাখতে একটা ফ্রি অ্যাকাউন্ট লাগে।', // DRAFT (OV-10)
      },
    },
    // Personal study (P2-S4, PRD C.6, C.7, C.10, C.14): bookmarks, My Mistakes, status dots, Home strips, settings.
    // Exams (P2-S6a, PRD C.9, G, UI_PAGE_INVENTORY STU-03..STU-08, OV-14..OV-18).
    exams: {
      title: 'পরীক্ষা', // DOC (K.1)
      customTitle: '{subject} · কাস্টম পরীক্ষা', // DRAFT
      boardTitle: '{body} {year} · {subject}', // DRAFT
      offline: 'নেট নেই। আগে যা এসেছিল তা দেখানো হচ্ছে।', // DRAFT
      loading: 'পরীক্ষা আসছে…', // DRAFT (screen readers)
      error: 'পরীক্ষার তথ্য আনা যায়নি', // DRAFT
      reference: 'রেফারেন্স', // DRAFT (K.8)
      boardNoMcq: 'এই পেপারে MCQ নেই, তাই পরীক্ষা দেওয়া যাবে না', // DRAFT
      loginPrompt: {
        title: 'পরীক্ষা দিতে লগ ইন করো',
        body: 'সময় ধরে পরীক্ষা দিতে আর ফলাফল রাখতে একটা ফ্রি অ্যাকাউন্ট লাগে।',
      }, // DRAFT (K.4)
      hub: {
        description: 'সময় ধরে MCQ পরীক্ষা দাও', // DOC (K.1)
        openTitle: 'চলমান পরীক্ষা', // DRAFT
        resume: 'চালিয়ে যাও', // DRAFT
        left: 'বাকি {time}', // DRAFT
        createOwn: 'নিজের পরীক্ষা বানাও', // DOC (STU-03)
        modelTitle: 'মডেল টেস্ট', // DOC (STU-03)
        noModel: 'এখন কোনো মডেল টেস্ট চালু নেই', // DOC (STU-03)
        pastTitle: 'আগের পরীক্ষা', // DRAFT
        noPast: 'প্রথম পরীক্ষাটা দিয়ে দেখো', // DOC (STU-03)
        guestTitle: 'পরীক্ষা দিতে লগ ইন করো', // DRAFT (K.4)
        guestBody: 'সময় ধরে পরীক্ষা দিতে আর ফলাফল রাখতে একটা ফ্রি অ্যাকাউন্ট লাগে।', // DRAFT
        kindCustom: 'কাস্টম', // DRAFT
        kindBoard: 'বোর্ড প্রশ্ন', // DRAFT
        kindModel: 'মডেল টেস্ট', // DRAFT
        emptyResult: 'কোনো উত্তর জমা পড়েনি', // DOC (STU-07)
        ranked: 'র‍্যাঙ্কড', // DOC (STU-03 mock)
        premium: 'প্রিমিয়াম', // DOC (STU-03 "Premium tag")
        modelMeta: '{count}টি প্রশ্ন · {minutes} মিনিট', // DRAFT
        waitingResult: 'ফলাফল প্রকাশ হবে {when}', // DOC (STU-07)
        window: {
          range: '{from} – {to}', // DRAFT
          from: '{from} থেকে', // DRAFT
          until: '{to} পর্যন্ত', // DRAFT
          anytime: 'যেকোনো সময়', // DRAFT
        },
      },
      builder: {
        title: 'নিজের পরীক্ষা বানাও', // DOC (STU-04)
        subject: 'বিষয়', // DRAFT
        paper: 'পত্র', // DRAFT
        chapters: 'অধ্যায়', // DRAFT
        topic: 'টাইপ', // founder rule (P2-S3)
        allTopics: 'সব টাইপ', // DRAFT
        count: 'প্রশ্ন', // DRAFT
        duration: 'সময় (মিনিট)', // DRAFT
        negative: 'ভুল উত্তরে নম্বর কাটা', // DRAFT (Q6)
        negNone: 'কাটা হবে না', // DRAFT
        neg025: '−০.২৫', // DRAFT
        neg05: '−০.৫', // DRAFT
        pickSubject: 'আগে একটা বিষয় বেছে নাও', // DRAFT
        pickChapter: 'অন্তত একটা অধ্যায় বেছে নাও', // DRAFT
        summary: '{count}টি প্রশ্ন · {minutes} মিনিট', // DOC (STU-04 mock)
        summaryBlock: '{count}টি প্রশ্ন · {minutes} মিনিট (পুরো প্যাসেজ রাখতে প্রশ্ন একটু বেশি)', // DRAFT (G.10)
        poolSmall: 'এই অধ্যায়গুলোতে মাত্র {n}টি প্রশ্ন আছে', // DOC (STU-04)
        adjust: 'প্রশ্ন সংখ্যা কমিয়ে নাও', // DRAFT
        start: 'পরীক্ষা শুরু করো', // DOC (STU-04)
        needsNet: 'পরীক্ষা শুরু করতে নেট লাগবে', // DRAFT
        checking: 'প্রশ্ন গুনছি…', // DRAFT
      },
      startSheet: {
        title: 'পরীক্ষা শুরু করবে?', // DRAFT (OV-14)
        facts: '{count}টি প্রশ্ন · {minutes} মিনিট', // DRAFT
        negative: 'ভুল উত্তরে প্রতিটিতে {n} কাটা যাবে', // DRAFT
        noNegative: 'ভুল উত্তরে নম্বর কাটা যাবে না', // DRAFT
        timerNote: 'শুরু করলে সময় চলতে থাকবে — বের হলেও থামবে না।', // DRAFT
        go: 'শুরু করো', // DOC (OV-14)
        failed: 'শুরু করা যায়নি', // DOC (OV-14)
        closed: 'এই পরীক্ষা এখন আর শুরু করা যাবে না', // DRAFT
        needsNet: 'শুরু করতে নেট লাগবে', // DRAFT
      },
      intro: {
        title: 'পরীক্ষার নিয়ম', // DRAFT (STU-05)
        questions: 'প্রশ্ন', // DRAFT
        duration: 'সময়', // DRAFT
        marks: 'প্রতি ঠিক উত্তরে নম্বর', // DRAFT
        negative: 'প্রতি ভুলে কাটা', // DRAFT
        start: 'শুরু করো', // DOC (STU-05)
        resume: 'চালিয়ে যাও', // DRAFT
        notFound: 'এই পরীক্ষা পাওয়া যায়নি', // DRAFT
        closed: 'পরীক্ষার সময় শেষ', // DOC (STU-05)
        used: 'এই পরীক্ষা আর দেওয়া যাবে না', // DOC (STU-05)
        minutes: '{n} মিনিট', // DRAFT
        window: 'সময়সীমা', // DRAFT
        attemptsLeft: 'আর কতবার দেওয়া যাবে', // DRAFT
        notYet: 'পরীক্ষা এখনো শুরু হয়নি', // DRAFT
        releaseNote: 'ফলাফল প্রকাশ হবে {when}', // DOC (STU-07)
      },
      runner: {
        timeLeft: 'বাকি সময়', // DRAFT
        left: 'বাকি {time}', // DRAFT (aria announcement)
        submitPendingShort: 'সাবমিট বাকি', // DOC (§4.4.5 pill)
        progress: '{i}/{n}', // DOC
        progressLabel: 'প্রশ্ন {i}, মোট {n}টি', // DRAFT (aria)
        saved: 'সেভ হয়েছে', // DRAFT (STU-06 "Saved pill")
        saving: 'সেভ হচ্ছে…', // DOC (STU-06)
        offlinePill: 'অফলাইন — ফোনে সেভ হচ্ছে', // DOC (STU-06)
        serverBanner: 'সার্ভারে সমস্যা — উত্তর ফোনে সেভ আছে', // DOC (STU-06)
        submitPending: 'সাবমিট হবে নেট এলে — উত্তর ফোনে সেভ আছে', // DOC (G.7)
        noStorage: 'এই ব্রাউজারে অফলাইন সেভ চলবে না — নেট চালু রাখো', // DOC (G.5)
        rankedNote: 'সময় শেষ হলে নেট না থাকলে শেষ সেভ হওয়া উত্তর গণনা হবে', // DOC (G.8)
        prev: 'আগের প্রশ্ন', // DRAFT
        next: 'পরের প্রশ্ন', // DRAFT
        mark: 'পরে দেখব', // DRAFT
        unmark: 'চিহ্ন সরাও', // DRAFT
        marked: 'চিহ্নিত', // DRAFT
        grid: 'প্রশ্ন তালিকা', // DOC (OV-15)
        submit: 'জমা দাও', // DOC (OV-15, OV-16)
        clearAnswer: 'উত্তর মুছে দাও', // DRAFT
        option: 'অপশন {n}', // DRAFT (aria)
        loading: 'পরীক্ষা খোলা হচ্ছে…', // DRAFT
        loadFailed: 'পরীক্ষা খোলা যায়নি', // DRAFT
        timeUp: 'সময় শেষ। উত্তর জমা হচ্ছে…', // DRAFT
        negativeNote: 'ভুল উত্তরে নম্বর কাটা যাবে', // DRAFT
        stimulus: 'প্যাসেজ', // DRAFT
      },
      grid: {
        title: 'প্রশ্ন তালিকা', // DOC (OV-15)
        answered: 'উত্তর দেওয়া', // DRAFT
        unanswered: 'বাকি', // DRAFT
        marked: 'চিহ্নিত', // DRAFT
        current: 'এখন এখানে', // DRAFT
        jump: 'প্রশ্ন {n}-এ যাও', // DRAFT (aria)
      },
      submitSheet: {
        title: 'জমা দেবে?', // DRAFT (OV-16)
        counts: 'উত্তর দেওয়া {a}টি · বাকি {u}টি · চিহ্নিত {m}টি', // DOC (G.11)
        confirm: 'জমা দাও', // DOC (OV-16)
        back: 'ফিরে যাও', // DOC (OV-16)
        failed: 'জমা দেওয়া যায়নি। আবার চেষ্টা করো।', // DRAFT
        working: 'জমা হচ্ছে…', // DRAFT
      },
      leaveSheet: {
        body: 'পরীক্ষা চলছে। বের হলেও সময় চলতে থাকবে।', // DOC (§3.3)
        stay: 'পরীক্ষায় থাকো', // DOC (OV-18)
        leave: 'বের হও', // DOC (OV-18)
      },
      deviceSheet: {
        title: 'পরীক্ষা অন্য জায়গায় খোলা আছে', // DRAFT (OV-17)
        body: 'পরীক্ষাটা অন্য একটা ডিভাইসে/ট্যাবে খোলা আছে। এখানে চালালে আগেরটা বন্ধ হয়ে যাবে, আর ওই ডিভাইসে নেট ছাড়া দেওয়া কিছু উত্তর থাকলে সেগুলো এখানে আসবে না।', // DOC (G.7.1)
        confirm: 'এই ডিভাইসে পরীক্ষা চালিয়ে যাও', // DOC (OV-17)
        cancel: 'বাতিল', // DOC (OV-17)
        needsNet: 'নেট লাগবে', // DOC (OV-17)
        failed: 'এখানে চালানো যায়নি। আবার চেষ্টা করো।', // DRAFT
      },
      superseded: {
        title: 'পরীক্ষাটা এখন অন্য ডিভাইসে চলছে।', // DOC (G.7.1 #4)
        lost: 'এই ডিভাইসের {n}টি উত্তর পাঠানো যায়নি।', // DRAFT
        again: 'এখানে আবার চালাও', // DOC (G.7.1 #4)
      },
      result: {
        title: 'ফলাফল', // DRAFT
        score: '{score}/{max}', // DOC (STU-07 mock)
        correct: 'ঠিক', // DOC
        wrong: 'ভুল', // DOC
        unanswered: 'বাকি', // DOC
        negative: '(−{n})', // DOC
        timeUsed: 'সময় {n} মিনিট', // DOC (STU-07 mock)
        chapters: 'অধ্যায় অনুযায়ী', // DRAFT
        chapterLine: 'অধ্যায় {no}: {pct}%', // DOC (STU-07 mock)
        reviewMistakes: 'ভুলগুলো দেখো', // DOC (STU-07)
        reviewAll: 'সব উত্তর দেখো', // DRAFT
        practiceMistakes: 'এই পরীক্ষার ভুলগুলো অনুশীলন', // DOC (STU-07)
        empty: 'কোনো উত্তর জমা পড়েনি', // DOC (STU-07)
        emptyHint: 'নেট ফিরলে সময়ের মধ্যে দেওয়া উত্তর যোগ হতে পারে।', // DRAFT
        lateSync: 'নেট ফেরার পর পাঠানো উত্তর যোগ হয়েছে।', // DRAFT
        mayUpdate: 'কিছু উত্তর এখনো আসতে পারে — ফলাফল বদলাতে পারে।', // DRAFT
        building: 'ফলাফল তৈরি হচ্ছে…', // DOC (STU-07)
        waiting: 'ফলাফল প্রকাশ হবে {time}', // DOC (STU-07)
        home: 'পরীক্ষা তালিকায় যাও', // DRAFT
        notFinished: 'পরীক্ষা এখনো চলছে', // DRAFT
        negativeNote: 'ভুল উত্তরে কাটা: {n}', // DRAFT
      },
      review: {
        title: 'উত্তর দেখো', // DRAFT
        filterAll: 'সব', // DOC (STU-08)
        filterWrong: 'ভুল', // DOC (STU-08)
        filterUnanswered: 'বাকি', // DOC (STU-08)
        emptyWrong: 'কোনো ভুল নেই — দারুণ!', // DOC (STU-08)
        emptyUnanswered: 'কোনো প্রশ্ন বাকি নেই', // DRAFT
        yourAnswer: 'তোমার উত্তর', // DRAFT
        correctAnswer: 'সঠিক উত্তর', // DRAFT
        notAnswered: 'উত্তর দাওনি', // DRAFT
        correction: 'এই প্রশ্নের উত্তর পরে সংশোধন করা হয়েছে: সঠিক উত্তর {letter}', // DOC (E.2)
        correctionPosition: 'এই প্রশ্নের উত্তর পরে সংশোধন করা হয়েছে। প্রশ্ন পাতায় এখনকার উত্তর দেখো।', // DRAFT
        next: 'পরের প্রশ্ন', // DOC (STU-08)
        more: 'আরও দেখাও', // DRAFT
        marks: '{n} নম্বর', // DRAFT
        notAvailable: 'এই পরীক্ষার উত্তর দেখা যাবে না', // DRAFT
        waiting: 'ফলাফল প্রকাশ হলে উত্তর দেখা যাবে', // DOC (STU-08)
        openQuestion: 'প্রশ্নের পাতা', // DRAFT
        explanation: 'ব্যাখ্যা', // DRAFT
        conceptTitle: 'ধারণা', // DRAFT
        reasoningTitle: 'যুক্তি', // DRAFT
        misconceptionTitle: 'সাধারণ ভুল', // DRAFT
      },
      errors: {
        IN_EXAM: 'আগে পরীক্ষাটা শেষ করো', // DOC (G.9)
        RATE_LIMITED: 'একটু পরে আবার চেষ্টা করো', // DOC
      },
    },
    me: {
      title: 'আমি', // DRAFT (STU-09)
      planFree: 'ফ্রি প্ল্যান', // DRAFT
      planPremium: '{name} · {date} পর্যন্ত', // DRAFT
      payments: 'আমার পেমেন্ট', // DRAFT
      hscYear: 'এইচএসসি {year}', // DRAFT
      subjectsTitle: 'বিষয়ের অগ্রগতি', // DRAFT
      subjectsEmpty: 'প্রশ্ন যোগ হলে বিষয়ের অগ্রগতি এখানে দেখাবে', // DRAFT
      subjectCount: '{answered}/{total} প্রশ্ন', // DRAFT
      subjectBar: '{name}: {percent}% সম্পন্ন', // DRAFT (aria)
      weakTitle: 'দুর্বল অধ্যায়', // DOC (C.10)
      weakEmpty: '১০টা প্রশ্ন করলেই দুর্বল অধ্যায় দেখাবে', // DOC (STU-09)
      weakBadge: 'দুর্বল', // DRAFT
      weakAccuracy: 'নির্ভুলতা {n}% · {answers}টি উত্তর', // DRAFT
      practice: 'অনুশীলন করো', // DOC (STU-09)
      examsTitle: 'শেষ তিনটি পরীক্ষা', // DRAFT
      examsEmpty: 'এখনো কোনো পরীক্ষা দাওনি', // DRAFT
      examsAction: 'পরীক্ষা দাও', // DRAFT
      score: '{n}/{max}', // DRAFT
      scoreHeld: 'ফল পরে আসবে', // DRAFT
      examNoScore: 'জমা হয়নি', // DRAFT
      noticeTitle: 'নোটিশ', // DRAFT
      noticeNew: 'নতুন', // DRAFT (STU-14)
      linksTitle: 'আমার জিনিসপত্র', // DRAFT
      bookmarks: 'বুকমার্ক', // DRAFT
      mistakes: 'আমার ভুলগুলো', // DRAFT
      reports: 'আমার রিপোর্ট', // DRAFT
      notices: 'নোটিশ', // DRAFT
      settings: 'সেটিংস', // DRAFT
      devices: 'ডিভাইস', // DRAFT
      loading: 'তোমার পাতা আসছে', // DRAFT
      failed: 'পাতাটা আনা যায়নি।', // DRAFT
      offline: 'নেট নেই। আগে যা এসেছিল তা দেখানো হচ্ছে।', // DRAFT
      progressTitle: '{subject} · অগ্রগতি', // DRAFT (STU-10)
      progressBack: 'আমি', // DRAFT
      progressEmpty: 'এই বিষয়ে এখনো কিছু করোনি', // DOC (STU-10)
      progressEmptyAction: 'অনুশীলন শুরু করো', // DRAFT
      noQuestions: 'এই অধ্যায়ে এখনো প্রশ্ন যোগ হয়নি', // DRAFT
      chapterDone: '{answered}/{total} প্রশ্ন · {percent}%', // DRAFT
      accuracy: 'নির্ভুলতা {n}%', // DRAFT
      accuracyNone: 'এখনো উত্তর দাওনি', // DRAFT
      reference: 'রেফারেন্স', // DRAFT
    },
    notices: {
      title: 'নোটিশ', // DOC (STU-14)
      empty: 'কোনো নোটিশ নেই', // DOC (STU-14)
      unread: 'নতুন', // DOC (STU-14)
      read: 'পড়া হয়েছে', // DRAFT
      pinned: 'পিন করা', // DRAFT
      expand: 'পুরোটা পড়ো', // DRAFT
      collapse: 'গুটিয়ে নাও', // DRAFT
      loading: 'নোটিশ আসছে', // DRAFT
      failed: 'নোটিশ আনা যায়নি।', // DRAFT
      offline: 'নেট নেই। আগে যা এসেছিল তা দেখানো হচ্ছে।', // DRAFT
      dismiss: 'নোটিশটা সরিয়ে দাও', // DRAFT (Home line)
      openAll: 'সব নোটিশ', // DRAFT
    },
    reports: {
      title: 'আমার রিপোর্ট', // DRAFT
      empty: 'তুমি এখনো কোনো ভুল জানাওনি', // DOC (STU-13)
      emptyAction: 'প্রশ্ন খুঁজে দেখো', // DRAFT
      loading: 'রিপোর্ট আসছে', // DRAFT
      failed: 'রিপোর্টগুলো আনা যায়নি।', // DRAFT
      offline: 'নেট নেই। আগে যা এসেছিল তা দেখানো হচ্ছে।', // DRAFT
      more: 'আরও দেখাও', // DRAFT
      reported: 'জানিয়েছ: {when}', // DRAFT
      resolved: 'বন্ধ হয়েছে: {when}', // DRAFT
      note: 'আমাদের উত্তর', // DRAFT
      openQuestion: 'প্রশ্নটি খোলো', // DRAFT
      hidden: 'প্রশ্নটি এখন দেখা যাচ্ছে না', // DRAFT
      statusLabel: 'অবস্থা', // DRAFT
      status: {
        OPEN: 'খোলা', // DOC (C.8)
        IN_REVIEW: 'দেখা হচ্ছে', // DOC (C.8)
        FIXED: 'ঠিক করা হয়েছে', // DOC (STU-13)
        REJECTED: 'ভুল নয়', // DOC (C.8 "Not a mistake")
        DUPLICATE: 'ডুপ্লিকেট', // DRAFT
      },
      category: {
        WRONG_ANSWER: 'উত্তর ভুল', // DOC (STU-13 mock)
        WRONG_EXPLANATION: 'ব্যাখ্যা ভুল', // DRAFT
        TYPO: 'বানান বা টাইপের ভুল', // DRAFT
        BROKEN_FORMULA_OR_IMAGE: 'সূত্র বা ছবি ঠিকমতো দেখা যায় না', // DRAFT
        WRONG_CHAPTER: 'ভুল অধ্যায়ে আছে', // DRAFT
        DUPLICATE: 'একই প্রশ্ন আরও আছে', // DRAFT
        COPYRIGHT: 'কপিরাইট নিয়ে আপত্তি', // DRAFT
        OTHER: 'অন্য কিছু', // DRAFT
      },
      sheet: {
        trigger: 'ভুল জানাও', // DOC (OV-11)
        title: 'ভুল জানাও', // DOC (OV-11)
        legend: 'কী ভুল?', // DRAFT
        commentLabel: 'আরও কিছু বলবে? (ঐচ্ছিক)', // DRAFT
        commentCount: '{n}/{max}', // DRAFT
        submit: 'জমা দাও', // DOC (OV-11)
        success: 'ধন্যবাদ! আমরা দেখছি', // DOC (OV-11)
        merged: 'ধন্যবাদ! আগের রিপোর্টটি নতুন করে জমা হয়েছে', // DRAFT
        seeReports: 'আমার রিপোর্ট দেখো', // DRAFT
        done: 'ঠিক আছে', // DRAFT
        pick: 'একটি ধরন বেছে নাও', // DRAFT
        failed: 'রিপোর্ট জমা হয়নি। আবার চেষ্টা করো।', // DRAFT
        offline: 'নেট নেই। জমা দিতে নেট লাগবে।', // DRAFT
        notFound: 'এই প্রশ্নটি আর পাওয়া যাচ্ছে না।', // DRAFT
        throttleUser: 'এক ঘণ্টায় অনেক রিপোর্ট হয়ে গেছে। কিছুক্ষণ পরে আবার চেষ্টা করো।', // DRAFT [LD-PENDING]
        throttleGuest:
          'এক ঘণ্টায় বেশি রিপোর্ট হয়ে গেছে। সাইন ইন করলে আরও জানাতে পারবে, অথবা কিছুক্ষণ পরে চেষ্টা করো।', // DRAFT [LD-PENDING]
        signIn: 'সাইন ইন করো', // DRAFT
      },
    },
    personal: {
      status: {
        unseen: 'না দেখা', // DOC (DESIGN_SYSTEM status dot)
        correct: 'ঠিক', // DOC
        wrong: 'ভুল', // DOC
        loadingLabel: 'অবস্থা আসছে', // DRAFT
      },
      bookmark: {
        add: 'বুকমার্ক করো', // DRAFT
        remove: 'বুকমার্ক সরাও', // DRAFT
        failed: 'বুকমার্ক করা গেল না। আবার চেষ্টা করো।', // DRAFT
        limitTitle: 'বুকমার্কের সীমা শেষ', // DRAFT
        limitBody:
          'ফ্রি প্ল্যানে {limit}টি পর্যন্ত বুকমার্ক রাখা যায়। তোমার আছে {count}টি। আগেরগুলো মুছবে না; নতুন রাখতে কিছু সরিয়ে জায়গা করো, অথবা প্রিমিয়ামে সীমা থাকে না।', // DRAFT
        limitManage: 'বুকমার্কগুলো দেখো', // DRAFT
        limitClose: 'ঠিক আছে', // DRAFT
      },
      home: {
        resumeTitle: 'যেখান থেকে থেমেছিলে', // DOC (PUB-01)
        resumeCta: 'চালিয়ে যাও', // DRAFT
        goalTitle: 'আজকের লক্ষ্য', // DRAFT
        goalProgress: '{n} / {goal}', // DRAFT
        goalLabel: 'আজ {n}টি প্রশ্ন করেছ, লক্ষ্য {goal}টি', // DRAFT
        goalMet: 'আজকের লক্ষ্য পূর্ণ', // DRAFT
        streakTitle: 'টানা দিন', // DRAFT
        streakDays: '{n} দিন', // DRAFT
        streakNone: 'আজ লক্ষ্য পূরণ করলে ধারা শুরু হবে', // DRAFT
        streakFreeze: 'একদিন বাদ গেলে ধারা থাকবে (১৪ দিনে একবার)', // DRAFT
        streakNoFreeze: 'বাদ পড়া দিনের সুযোগ এখন ব্যবহার হয়ে গেছে', // DRAFT
        loading: 'তোমার অগ্রগতি আসছে', // DRAFT
        error: 'অগ্রগতি দেখানো গেল না', // DRAFT
      },
      mistakes: {
        title: 'আমার ভুলগুলো', // DOC (STU-11)
        count: '{n}টি ভুল জমেছে', // DRAFT
        practice: 'আমার ভুলগুলো অনুশীলন করো', // DOC (STU-11)
        empty: 'এখনো কোনো ভুল জমেনি — অনুশীলন শুরু করো', // DOC (STU-11)
        emptyAction: 'অনুশীলনে যাও', // DRAFT
        emptyFilter: 'এই বিষয়ে কোনো ভুল নেই', // DRAFT
        wrongTimes: '{n} বার ভুল', // DOC (STU-11 mock)
        lastWrong: 'শেষ ভুল {when}', // DRAFT
        remove: 'সরাও', // DOC (STU-11)
        removed: 'ভুলের তালিকা থেকে সরানো হয়েছে', // DRAFT
        undo: 'ফিরিয়ে আনো', // DRAFT
        failed: 'এখন করা গেল না। আবার চেষ্টা করো।', // DRAFT
        offlineAction: 'সরাতে নেট লাগবে', // DRAFT
        practiceTitle: 'আমার ভুলগুলো', // DRAFT
      },
      bookmarks: {
        title: 'বুকমার্ক', // DOC (STU-12)
        count: '{n}টি বুকমার্ক', // DRAFT
        limit: '{n}/{limit}', // DOC (STU-12 "১৮৭/২০০")
        limitLabel: '{limit}টির মধ্যে {n}টি বুকমার্ক', // DRAFT
        limitReached: 'সীমা শেষ। নতুন বুকমার্ক রাখতে কিছু সরাও।', // DRAFT
        practice: 'বুকমার্ক অনুশীলন করো', // DOC (STU-12)
        empty: 'কোনো বুকমার্ক নেই — প্রশ্নের পাশে বুকমার্ক চাপো', // DOC (STU-12)
        emptyAction: 'প্রশ্ন খোঁজো', // DRAFT
        emptyFilter: 'এই বিষয়ে কোনো বুকমার্ক নেই', // DRAFT
        remove: 'সরাও', // DRAFT
        removed: 'বুকমার্ক সরানো হয়েছে', // DRAFT
        undo: 'ফিরিয়ে আনো', // DRAFT
        failed: 'এখন করা গেল না। আবার চেষ্টা করো।', // DRAFT
        offlineAction: 'সরাতে নেট লাগবে', // DRAFT
        practiceTitle: 'বুকমার্ক', // DRAFT
      },
      list: {
        allSubjects: 'সব বিষয়', // DRAFT
        subjectFilter: 'বিষয়', // DRAFT
        more: 'আরও দেখাও', // DRAFT
        loading: 'তালিকা আসছে', // DRAFT
        reference: 'রেফারেন্স', // DOC (K.8)
        offline: 'নেট নেই। আগে যা এসেছিল তা দেখানো হচ্ছে।', // DRAFT
        today: 'আজ', // DRAFT
        yesterday: 'গতকাল', // DRAFT
        open: 'প্রশ্নটি খোলো', // DRAFT
        mcq: 'বহুনির্বাচনি', // DRAFT
        cq: 'সৃজনশীল', // DRAFT
      },
      practiceLogin: 'সাইন ইন করলে তোমার ভুল আর বুকমার্ক নিয়ে অনুশীলন করা যায়', // DRAFT
      settings: {
        title: 'সেটিংস', // DOC (STU-15)
        language: 'ইন্টারফেসের ভাষা', // DOC
        langBn: 'বাংলা', // DOC
        langEn: 'English', // DOC
        displayName: 'তোমার নাম', // DRAFT
        hscYear: 'এইচএসসি সাল (ঐচ্ছিক)', // DRAFT
        dailyGoal: 'প্রতিদিনের লক্ষ্য', // DOC (C.14)
        dailyGoalHint: 'দিনে কয়টি প্রশ্ন করবে (১০ থেকে ২০০)', // DRAFT
        devices: 'আমার ডিভাইস', // DRAFT
        devicesHint: 'কোথায় কোথায় সাইন ইন আছে দেখো', // DRAFT
        save: 'সংরক্ষণ করো', // DRAFT
        saved: 'সংরক্ষণ হয়েছে', // DRAFT
        failed: 'সংরক্ষণ করা গেল না। আবার চেষ্টা করো।', // DRAFT
        invalid: 'ঘরগুলো আবার দেখো: নাম খালি রাখা যাবে না, লক্ষ্য ১০ থেকে ২০০।', // DRAFT
        deleteAccount: 'অ্যাকাউন্ট মুছে ফেলো', // DOC (OV-20)
        deleteHint: 'সব ডিভাইস থেকে সাইন-আউট হবে', // DRAFT
        dangerTitle: 'অ্যাকাউন্ট', // DRAFT
        offline: 'নেট নেই। সংরক্ষণ করতে নেট লাগবে।', // DRAFT
      },
      deleteDialog: {
        title: 'অ্যাকাউন্ট মুছে ফেলবে?', // DOC (OV-20)
        body: 'তোমার ব্যক্তিগত তথ্য ৩০ দিনের মধ্যে মুছে ফেলা বা নাম-পরিচয় সরিয়ে রাখা হবে। পেমেন্ট ও অডিট রেকর্ড নাম ছাড়া রাখা হবে। এখনই সব ডিভাইস থেকে সাইন-আউট হয়ে যাবে।', // DOC (OV-20 consequences)
        confirm: 'হ্যাঁ, মুছে ফেলার অনুরোধ করো', // DRAFT
        cancel: 'না, থাক', // DRAFT
        failed: 'অনুরোধ জমা দেওয়া গেল না। আবার চেষ্টা করো।', // DRAFT
        working: 'জমা হচ্ছে', // DRAFT
        done: 'মুছে ফেলার অনুরোধ নেওয়া হয়েছে। তুমি সাইন-আউট হয়েছ।', // DRAFT
      },
    },
    plans: {
      // P2-S8a copy. Drafted from PRD I.2/I.3 and UI_PAGE_INVENTORY (PUB-14, STU-16, STU-17, OV-12, OV-13); every line
      // not marked DOC awaits founder review [LD-PENDING copy review].
      limit: {
        ctaPricing: 'প্রিমিয়াম দেখো', // DOC (OV-12)
        tomorrow: 'কাল আবার', // DOC (OV-12)
        ok: 'ঠিক আছে', // DRAFT
        BOOKMARK_MAX: {
          title: 'বুকমার্কের সীমা শেষ', // DRAFT
          body: 'ফ্রি প্ল্যানে {limit}টি পর্যন্ত বুকমার্ক রাখা যায়। তোমার আছে {used}টি। আগেরগুলো মুছবে না; নতুন রাখতে কিছু সরাও, অথবা প্রিমিয়াম নাও।', // DRAFT
        },
        EXAMS_PER_DAY: {
          title: 'আজকের পরীক্ষার সীমা শেষ', // DRAFT
          body: 'ফ্রি প্ল্যানে দিনে {limit}টি পরীক্ষা দেওয়া যায়। আজ {used}টি দিয়েছ। কাল আবার দিতে পারবে।', // DRAFT
        },
        MISTAKE_PRACTICE_SESSIONS_PER_DAY: {
          title: 'আজকের ভুল-অনুশীলন শেষ', // DRAFT
          body: 'ফ্রি প্ল্যানে দিনে {limit}বার ভুলগুলো অনুশীলন করা যায়। তোমার ভুলের তালিকা আগের মতোই আছে।', // DRAFT
        },
        MODEL_TEST_ACCESS: {
          title: 'এটা প্রিমিয়াম মডেল টেস্ট', // DRAFT
          body: 'এই মডেল টেস্ট দিতে প্রিমিয়াম লাগে। বহুনির্বাচনি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা সবসময় ফ্রি।', // DRAFT (P2-S10a: scoped to MCQ)
        },
        PRACTICE_CHECKS_PER_DAY: {
          title: 'আজকের উত্তর যাচাই শেষ', // DRAFT
          body: 'ফ্রি প্ল্যানে দিনে {limit}টি প্রশ্নের উত্তর যাচাই করা যায়। আজ {used}টি করেছ। কাল আবার নতুন করে পাবে।', // DRAFT
        },
        CQ_ANSWER_VIEW: {
          title: 'সৃজনশীল প্রশ্নের উত্তর প্রিমিয়ামে', // DRAFT
          body: 'এই অধ্যায়ের সৃজনশীল প্রশ্নের উত্তর দেখতে প্রিমিয়াম লাগে। প্রশ্নগুলো সবসময় পড়তে পারবে।', // DRAFT
        },
      },
      pricing: {
        title: 'প্ল্যান ও দাম', // DRAFT
        description:
          'ফ্রি আর প্রিমিয়াম প্ল্যানের তুলনা। বহুনির্বাচনি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা সবসময় ফ্রি।', // DRAFT (P2-S10a: scoped to MCQ)
        honest: 'বহুনির্বাচনি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা সবসময় ফ্রি', // DRAFT (P2-S10a: was DOC "সঠিক উত্তর ও ব্যাখ্যা সবসময় ফ্রি"; CQ answers are Premium on gated chapters)
        buy: 'প্রিমিয়াম নাও', // DOC (PUB-14)
        free: 'ফ্রি', // DOC (PUB-14 mock)
        days: '{n} দিন', // DOC (PUB-14 mock)
        includes: 'যা যা পাবে', // DRAFT
        empty: 'এখন কোনো প্ল্যান কেনা যাচ্ছে না', // DOC (PUB-14)
        failed: 'প্ল্যান আনা যায়নি। আবার চেষ্টা করো।', // DRAFT
        yourPlan: 'তোমার বর্তমান প্ল্যান', // DRAFT
        was: 'আগের দাম', // DRAFT
        percentOff: '{n}% ছাড়', // DRAFT
        firstTimeNote: 'শুধু প্রথমবার কেনার জন্য', // DRAFT
        loginTitle: 'প্রিমিয়াম নিতে সাইন ইন করো', // DRAFT
        loginBody: 'পেমেন্ট জমা দিতে একটা ফ্রি অ্যাকাউন্ট লাগে।', // DRAFT
      },
      feature: {
        examsLimited: 'দিনে {n}টি পরীক্ষা', // DRAFT
        examsUnlimited: 'সীমাহীন পরীক্ষা', // DRAFT
        mistakesLimited: 'দিনে {n}বার ভুল অনুশীলন', // DRAFT
        mistakesUnlimited: 'সীমাহীন ভুল অনুশীলন', // DRAFT
        bookmarksLimited: '{n}টি বুকমার্ক', // DRAFT
        bookmarksUnlimited: 'সীমাহীন বুকমার্ক', // DRAFT
        modelTestsOn: 'প্রিমিয়াম মডেল টেস্ট', // DRAFT
        modelTestsOff: 'প্রিমিয়াম মডেল টেস্ট নেই', // DRAFT
        checksLimited: 'দিনে {n}টি উত্তর যাচাই', // DRAFT
        checksUnlimited: 'সীমাহীন উত্তর যাচাই', // DRAFT
      },
      checkout: {
        title: 'প্রিমিয়াম নাও', // DRAFT
        back: 'প্ল্যান দেখো', // DRAFT
        unavailable: 'এই প্ল্যান এখন কেনা যাচ্ছে না', // DOC (STU-16 empty, wording)
        firstTimeUsed:
          'এই অফার শুধু প্রথমবার কেনার জন্য। তুমি আগে প্রিমিয়াম নিয়েছ, তাই এটা নেওয়া যাবে না।', // DRAFT
        firstTimePending:
          'এই অফারের একটা পেমেন্ট আগে থেকেই যাচাইয়ের অপেক্ষায় আছে। তার ফল আসার পর আবার দেখো।', // DRAFT
        noAccount: 'এখন পেমেন্ট নেওয়া যাচ্ছে না। একটু পরে আবার দেখো।', // DRAFT
        exactAmount: 'ঠিক ৳{amount} পাঠাও', // DOC (PRD I.3)
        sendTo: 'এই বিকাশ নম্বরে পাঠাও', // DRAFT
        copy: 'কপি করো', // DRAFT
        copied: 'কপি হয়েছে', // DRAFT
        referenceLabel: 'তোমার রেফারেন্স কোড', // DRAFT
        referenceHint: 'বিকাশের রেফারেন্স ঘরে এটা লেখো।', // DRAFT
        stepsTitle: 'কীভাবে পাঠাবে', // DRAFT
        step1: 'বিকাশ অ্যাপ খুলে "সেন্ড মানি" বেছে নাও।', // DRAFT
        step2: 'উপরের নম্বরে ঠিক ৳{amount} পাঠাও।', // DRAFT
        step3: 'রেফারেন্স ঘরে {code} লেখো।', // DRAFT
        step4: 'পাঠানো হলে নিচের ফর্মে তোমার বিকাশ নম্বর আর ট্রানজেকশন আইডি দাও।', // DRAFT
        senderLabel: 'তোমার বিকাশ নম্বর', // DRAFT
        senderHint: 'যে নম্বর থেকে টাকা পাঠিয়েছ', // DRAFT
        trxLabel: 'ট্রানজেকশন আইডি', // DRAFT
        trxHint: 'বিকাশের মেসেজে পাবে, যেমন 9BH2KX4LQ1', // DRAFT
        amountLabel: 'পাঠানো টাকা (৳)', // DRAFT
        submit: 'জমা দাও', // DOC (STU-16)
        submitting: 'জমা হচ্ছে', // DRAFT
        senderInvalid: 'নম্বরটা ঠিক নেই। ০১ দিয়ে শুরু ১১ সংখ্যা লেখো।', // DRAFT
        trxInvalid: 'ট্রানজেকশন আইডি ৮ থেকে ১২ অক্ষরের হবে: ইংরেজি বড় হাতের অক্ষর আর সংখ্যা।', // DRAFT
        amountInvalid: 'টাকার অঙ্ক ঠিক নেই।', // DRAFT
        duplicate: 'এই ট্রানজেকশন আইডি আগে ব্যবহার হয়েছে', // DOC (PRD I.5)
        pendingCap: 'তোমার তিনটি পেমেন্ট এখনো যাচাই হচ্ছে। যাচাই হলে নতুন করে জমা দিও।', // DRAFT
        rateLimited: 'একটু পরে আবার চেষ্টা করো', // DOC (common)
        emailUnverified: 'আগে ইমেইল যাচাই করো', // DRAFT
        failed: 'জমা হয়নি। আবার চেষ্টা করো।', // DRAFT
        offline: 'অফলাইন — নেট এলে জমা দাও। তোমার লেখা থাকবে।', // DRAFT
        doneTitle: 'যাচাই চলছে', // DOC (PRD I.3)
        doneEta: 'সাধারণত ৬ ঘণ্টার মধ্যে', // DOC (PRD I.3; the live text is the admin setting paymentVerificationEta)
        doneLink: 'আমার পেমেন্ট দেখো', // DRAFT
      },
      verify: {
        title: 'আগে ইমেইল যাচাই করো', // DRAFT
        body: 'পেমেন্ট জমা দিতে ইমেইল যাচাই করা লাগে। ইনবক্সে পাঠানো লিংকে ক্লিক করো।', // DRAFT
        send: 'আবার ইমেইল পাঠাও', // DOC (OV-13)
        sent: 'ইমেইল পাঠানো হয়েছে', // DOC (OV-13)
        rateLimited: 'এক ঘণ্টায় ৩ বারের বেশি পাঠানো যায় না। একটু পরে চেষ্টা করো।', // DRAFT
        failed: 'পাঠানো যায়নি। আবার চেষ্টা করো।', // DRAFT
        offline: 'অফলাইন — নেট এলে পাঠাও', // DRAFT
        done: 'যাচাই করেছ? পাতাটা আবার খোলো।', // DRAFT
        close: 'পরে করব', // DOC (§4.2)
      },
      history: {
        title: 'আমার পেমেন্ট', // DRAFT
        empty: 'এখনো কোনো পেমেন্ট নেই', // DOC (STU-17)
        emptyAction: 'প্ল্যান দেখো', // DRAFT
        failed: 'পেমেন্টের তালিকা আনা যায়নি।', // DRAFT
        reference: 'রেফারেন্স', // DOC (common)
        trx: 'ট্রানজেকশন আইডি', // DRAFT
        until: 'মেয়াদ: {date} পর্যন্ত', // DRAFT
        retry: 'আবার জমা দাও', // DOC (STU-17)
        more: 'আরও দেখাও', // DRAFT
        reasonLabel: 'কারণ', // DRAFT
        status: {
          PENDING: 'যাচাই চলছে', // DOC (STU-17 mock)
          APPROVED: 'অনুমোদিত', // DRAFT
          REJECTED: 'বাতিল', // DOC (STU-17 mock)
          REVERSED: 'ফেরত দেওয়া হয়েছে', // DRAFT
        },
        reason: {
          TRX_NOT_FOUND: 'ট্রানজেকশন পাওয়া যায়নি', // DOC (STU-17 mock)
          AMOUNT_MISMATCH: 'টাকার অঙ্ক মেলেনি', // DRAFT
          SENDER_MISMATCH: 'প্রেরকের নম্বর মেলেনি', // DRAFT
          DUPLICATE: 'এই ট্রানজেকশন আগেই ব্যবহার হয়েছে', // DRAFT
          OTHER: 'অন্য কারণ', // DRAFT
        },
      },
    },
    guestLimit: {
      title: 'আরও দেখতে ফ্রি অ্যাকাউন্ট খোলো', // DOC (§6.2)
      body: 'ফ্রি অ্যাকাউন্ট খুললে সীমা ছাড়াই দেখো', // DOC (§6.2)
    },
    loginPrompt: {
      title: 'সৃজনশীলের উত্তর দেখতে লগ ইন করো — ১০ সেকেন্ড লাগবে', // founder-approved
      body: 'সৃজনশীল প্রশ্নের উত্তর দেখতে একটা ফ্রি অ্যাকাউন্ট লাগে।', // founder-approved (K.3)
    },
    sheet: {
      google: 'Google দিয়ে খোলো', // DOC (OV-09)
      email: 'ইমেইল দিয়ে সাইন ইন করো', // founder-approved
      later: 'পরে করব', // DOC (§4.2)
    },
  },
  adminPayments: {
    // Placeholder copy for what no founder text exists for is marked DRAFT; inventory/PRD strings are verbatim (DOC).
    notice: {
      APPROVED: {
        title: 'পেমেন্ট অনুমোদিত হয়েছে', // DRAFT
        body: 'তোমার পেমেন্ট অনুমোদিত হয়েছে। এখন থেকে {plan} চালু।', // DRAFT
      },
      REJECTED: {
        title: 'পেমেন্ট বাতিল হয়েছে', // DRAFT
        body: 'তোমার {plan} পেমেন্টটি যাচাই করা যায়নি।', // DRAFT
      },
      REVERSED: {
        title: 'পেমেন্ট ফেরত/বাতিল হয়েছে', // DRAFT
        body: 'তোমার {plan} পেমেন্টটি ফেরত/বাতিল করা হয়েছে।', // DRAFT
      },
    },
    status: {
      PENDING: 'পেন্ডিং', // DRAFT
      APPROVED: 'অনুমোদিত', // DRAFT
      REJECTED: 'বাতিল', // DRAFT
      REVERSED: 'ফেরত', // DRAFT
    },
    reason: {
      TRX_NOT_FOUND: 'ট্রানজেকশন পাওয়া যায়নি', // DRAFT
      AMOUNT_MISMATCH: 'টাকার পরিমাণ মেলেনি', // DRAFT
      SENDER_MISMATCH: 'প্রেরকের নম্বর মেলেনি', // DRAFT
      DUPLICATE: 'ডুপ্লিকেট', // DRAFT
      OTHER: 'অন্য কারণ', // DRAFT
    },
    list: {
      title: 'পেমেন্ট', // DRAFT
      description: 'সবচেয়ে পুরোনোটা আগে। বিকাশের স্টেটমেন্ট মিলিয়ে সিদ্ধান্ত নাও।', // DRAFT
      searchLabel: 'খোঁজো', // DRAFT
      searchHelp: 'ট্রানজেকশন আইডি, প্রেরকের নম্বর, রেফারেন্স কোড বা ইমেইল', // DRAFT
      statusLabel: 'অবস্থা', // DRAFT
      all: 'সব', // DRAFT
      from: 'শুরুর তারিখ', // DRAFT
      to: 'শেষ তারিখ', // DRAFT
      apply: 'ফিল্টার করো', // DRAFT
      empty: 'কোনো পেন্ডিং পেমেন্ট নেই', // DOC (ADM-15)
      emptyFiltered: 'এই ফিল্টারে কোনো পেমেন্ট নেই', // DRAFT
      failed: 'পেমেন্টের তালিকা আনা যায়নি', // DRAFT
      reference: 'রেফারেন্স', // DRAFT
      loading: 'পেমেন্ট লোড হচ্ছে', // DRAFT
      more: 'আরও দেখো', // DRAFT
      expected: 'প্রত্যাশিত', // DOC (ADM-15 mock)
      claimed: 'দাবি', // DOC (ADM-15 mock)
      shortBy: 'কম', // DRAFT
      moreBy: 'বেশি', // DRAFT
      previouslyRejected: 'আগে বাতিল', // DOC (ADM-15)
      taka: '৳{n}', // DOC
    },
    detail: {
      back: 'পেমেন্টের তালিকা', // DRAFT
      title: '{plan} · {user}', // DRAFT
      facts: 'পেমেন্টের তথ্য', // DRAFT
      plan: 'প্ল্যান', // DRAFT
      expected: 'প্রত্যাশিত পরিমাণ', // DRAFT
      claimed: 'দাবি করা পরিমাণ', // DRAFT
      sender: 'প্রেরকের নম্বর', // DRAFT
      trxId: 'ট্রানজেকশন আইডি', // DRAFT
      reference: 'রেফারেন্স কোড', // DRAFT
      submitted: 'জমা দেওয়া হয়েছে', // DRAFT
      receiving: 'রিসিভিং অ্যাকাউন্ট', // DRAFT
      user: 'ব্যবহারকারী', // DRAFT
      emailUnverified: 'ইমেইল যাচাই হয়নি', // DRAFT
      reviewedBy: 'সিদ্ধান্ত নিয়েছেন', // DRAFT
      rejection: 'বাতিলের কারণ', // DRAFT
      override: 'কম টাকার অনুমোদনের কারণ', // DRAFT
      entitlement: 'সদস্যতা', // DRAFT
      entitlementWindow: '{from} থেকে {to}', // DRAFT
      entitlementActive: 'চালু', // DRAFT
      entitlementRevoked: 'বাতিল করা', // DRAFT
      past: 'এই ব্যবহারকারীর অন্য পেমেন্ট', // DRAFT
      noPast: 'আর কোনো পেমেন্ট নেই', // DRAFT
      earlier: 'এই ট্রানজেকশন আইডি আগে বাতিল হয়েছিল', // DRAFT
      timeline: 'ইতিহাস', // DRAFT
      by: '{name}', // DRAFT
      system: 'সিস্টেম', // DRAFT
      approve: 'অনুমোদন', // DOC (OV-36)
      reject: 'বাতিল', // DOC (OV-37)
      edit: 'সম্পাদনা', // DOC (OV-38)
      reopen: 'আবার খোলো', // DOC (OV-39)
      reverse: 'ফেরত/বাতিল', // DOC (OV-40)
      grant: 'সদস্যতা দাও', // DRAFT
      revoke: 'সদস্যতা বাতিল করো', // DRAFT
      failed: 'পেমেন্টটি আনা যায়নি', // DRAFT
      reference2: 'রেফারেন্স', // DRAFT
      loading: 'পেমেন্ট লোড হচ্ছে', // DRAFT
      actions: {
        APPROVE: 'পেমেন্ট অনুমোদন হয়েছে', // DRAFT
        REJECT: 'পেমেন্ট বাতিল হয়েছে', // DRAFT
        EDIT: 'পেমেন্ট সম্পাদনা হয়েছে', // DRAFT
        REOPEN: 'পেমেন্ট আবার খোলা হয়েছে', // DRAFT
        REVERSE: 'পেমেন্ট ফেরত/বাতিল হয়েছে', // DRAFT
      },
      audit: {
        SUBMITTED: 'জমা দেওয়া হয়েছে', // DRAFT
        EDITED: 'সম্পাদনা', // DRAFT
        APPROVED: 'অনুমোদিত', // DRAFT
        REJECTED: 'বাতিল', // DRAFT
        REOPENED: 'আবার খোলা হয়েছে', // DRAFT
        REVERSED: 'ফেরত/বাতিল', // DRAFT
      },
    },
    overlays: {
      cancel: 'থাক', // DRAFT
      working: 'হচ্ছে…', // DRAFT
      approveTitle: 'পেমেন্ট অনুমোদন করবে?', // DRAFT
      approveBody:
        'বিকাশের স্টেটমেন্টে ট্রানজেকশনটা আছে কিনা দেখে নিয়েছ তো? অনুমোদন করলে সদস্যতা সঙ্গে সঙ্গে চালু হবে।', // DRAFT
      approveUnder: 'দাবি করা টাকা প্রত্যাশিতের চেয়ে কম। অনুমোদন করতে কারণ লেখো।', // DRAFT
      overrideLabel: 'কারণ', // DRAFT
      approveConfirm: 'অনুমোদন করো', // DRAFT
      rejectTitle: 'পেমেন্ট বাতিল করবে?', // DRAFT
      reasonLabel: 'বাতিলের কারণ', // DRAFT
      noteLabel: 'শিক্ষার্থীর জন্য নোট', // DRAFT
      noteHelp: 'শিক্ষার্থী এটা দেখতে পাবে।', // DRAFT
      rejectConfirm: 'বাতিল করো', // DRAFT
      editTitle: 'পেন্ডিং পেমেন্ট সম্পাদনা', // DRAFT
      editHelp: 'ভুল ঠিক করার জন্য। আগের আর পরের মান ইতিহাসে থাকবে।', // DRAFT
      editPlan: 'প্ল্যান', // DRAFT
      editAmount: 'দাবি করা টাকা', // DRAFT
      editNote: 'কেন বদলালে (ঐচ্ছিক)', // DRAFT
      editPriceNote: 'প্ল্যান বদলালে প্রত্যাশিত টাকা নতুন প্ল্যানের আজকের দাম হবে।', // DRAFT
      editSave: 'সেভ করো', // DOC (ADM-18 primary)
      reopenTitle: 'পেমেন্টটা আবার খুলবে?', // DRAFT
      reopenBody: 'পেমেন্টটা আবার পেন্ডিং হয়ে যাবে।', // DRAFT
      reopenConfirm: 'আবার খোলো', // DOC (OV-39)
      reopenConflict: 'এই ট্রানজেকশন আইডি দিয়ে আরেকটি পেমেন্ট চালু আছে', // DOC (PRD I.4)
      reopenConflictLink: 'সেই পেমেন্ট দেখো', // DRAFT
      reverseTitle: 'পেমেন্ট ফেরত/বাতিল করবে?', // DRAFT
      reverseBody: 'সদস্যতা বাতিল হয়ে যাবে এবং শিক্ষার্থীকে জানানো হবে। এটা ফেরানো যাবে না।', // DRAFT
      reverseReason: 'কারণ (আবশ্যক)', // DRAFT
      reverseConfirm: 'ফেরত/বাতিল করো', // DRAFT
      grantTitle: 'সদস্যতা দাও', // DRAFT
      grantPlan: 'প্ল্যান', // DRAFT
      grantStarts: 'শুরু (ঐচ্ছিক)', // DRAFT
      grantEnds: 'শেষ (ঐচ্ছিক)', // DRAFT
      grantDatesHelp: 'তারিখ না দিলে আগের সদস্যতার শেষ থেকে নিয়ম মেনে শুরু হবে।', // DRAFT
      grantReason: 'কারণ (আবশ্যক)', // DRAFT
      grantConfirm: 'সদস্যতা দাও', // DRAFT
      revokeTitle: 'সদস্যতা বাতিল করবে?', // DRAFT
      revokeBody: 'ব্যবহারকারী সঙ্গে সঙ্গে ফ্রি প্ল্যানে ফিরে যাবে।', // DRAFT
      revokeReason: 'কারণ (আবশ্যক)', // DRAFT
      revokeConfirm: 'বাতিল করো', // DRAFT
    },
    errors: {
      FORBIDDEN: 'এই কাজ তোমার জন্য না', // DRAFT
      NOT_FOUND: 'পেমেন্টটা পাওয়া যায়নি', // DRAFT
      BAD_REQUEST: 'তথ্য ঠিক নেই', // DRAFT
      ALREADY_APPROVED: 'আগেই অনুমোদিত', // DOC (OV-36)
      NOT_PENDING: 'পেমেন্টটা আর পেন্ডিং নেই', // DRAFT
      NOT_APPROVED: 'পেমেন্টটা অনুমোদিত নেই', // DRAFT
      NOT_REJECTED: 'পেমেন্টটা বাতিল অবস্থায় নেই', // DRAFT
      FIXED_END_PASSED: 'এই প্ল্যানের শেষ তারিখ পার হয়ে গেছে। অন্য প্ল্যান বেছে নাও।', // DOC (PRD I.6, wording DRAFT)
      PLAN_INVALID: 'এই প্ল্যানে মেয়াদ ঠিক করা নেই', // DRAFT
      OVERRIDE_REQUIRED: 'কম টাকার অনুমোদনে কারণ লিখতে হবে', // DRAFT
      NOTE_REQUIRED: '"অন্য কারণ" বাছলে নোট লিখতে হবে', // DRAFT
      NO_CHANGE: 'কিছুই বদলায়নি', // DRAFT
      INVALID_PLAN: 'প্ল্যানটা বেছে নেওয়া যাবে না', // DRAFT
      INVALID_WINDOW: 'শুরু আর শেষের তারিখ দুটোই দাও, আর শেষ হবে শুরুর পরে', // DRAFT
      ALREADY_REVOKED: 'সদস্যতা আগেই বাতিল', // DRAFT
      TRX_HELD: 'এই ট্রানজেকশন আইডি দিয়ে আরেকটি পেমেন্ট চালু আছে', // DOC (PRD I.4)
      failed: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।', // DOC (system.error)
    },
    done: 'হয়ে গেছে', // DRAFT
  },
  adminPlans: {
    list: {
      title: 'প্ল্যান', // DRAFT
      description: 'দাম বদলালে শুধু নতুন জমা দেওয়া পেমেন্টে প্রযোজ্য হবে।', // DOC (I.1)
      newButton: 'নতুন প্ল্যান', // DOC (ADM-17)
      failed: 'প্ল্যানের তালিকা আনা যায়নি', // DRAFT
      reference: 'রেফারেন্স', // DRAFT
      loading: 'প্ল্যান লোড হচ্ছে', // DRAFT
      free: 'ফ্রি', // DRAFT
      days: '{n} দিন', // DRAFT
      until: '{date} পর্যন্ত', // DRAFT
      rank: 'র‍্যাঙ্ক {n}', // DRAFT
      audience: { STUDENT: 'শিক্ষার্থী', TEACHER: 'শিক্ষক' }, // DRAFT
      status: { ACTIVE: 'চালু', HIDDEN: 'লুকানো', RETIRED: 'বন্ধ' }, // DRAFT
    },
    editor: {
      back: 'প্ল্যানের তালিকা', // DRAFT
      newTitle: 'নতুন প্ল্যান', // DRAFT
      code: 'কোড', // DRAFT
      codeHelp: 'বড় হাতের ইংরেজি অক্ষর, সংখ্যা আর _ (যেমন STUDENT_PREMIUM_1M)', // DRAFT
      audience: 'কার জন্য', // DRAFT
      nameBn: 'বাংলা নাম', // DRAFT
      nameEn: 'ইংরেজি নাম', // DRAFT
      price: 'দাম (টাকা)', // DRAFT
      termKind: 'মেয়াদ', // DRAFT
      termDays: 'কয়েক দিন', // DRAFT
      termFixed: 'নির্দিষ্ট তারিখ পর্যন্ত', // DRAFT
      durationDays: 'দিন', // DRAFT
      fixedEndAt: 'শেষ তারিখ', // DRAFT
      rank: 'র‍্যাঙ্ক', // DRAFT
      rankHelp: 'বেশি মানে ভালো প্ল্যান। সমান র‍্যাঙ্কের সদস্যতা একটার পর একটা চলে।', // DOC (I.6, wording DRAFT)
      sortOrder: 'সাজানোর ক্রম', // DRAFT
      status: 'অবস্থা', // DRAFT
      purchasable: 'কেনা যাবে', // DRAFT
      promo: 'অফার', // DRAFT (P2-S10a)
      promoHelp:
        'প্রাইসিং পাতায় পুরোনো দাম কেটে দেখানো হয় আর ছাড়ের শতাংশ নিজে থেকে হিসাব হয়। খালি রাখলে কোনো অফার নেই।', // DRAFT
      compareAt: 'পুরোনো দাম (টাকা)', // DRAFT
      noOffer: 'অফার নেই', // DRAFT
      discountPreview: '{n}% ছাড় দেখাবে', // DRAFT
      compareAtTooLow: 'পুরোনো দাম বর্তমান দামের চেয়ে বেশি হতে হবে', // DRAFT
      firstTimeOnly: 'শুধু প্রথমবার কেনার জন্য', // DRAFT
      firstTimeOnlyHelp: 'আগে পেমেন্ট দিয়ে কেনা সদস্যতা থাকলে এই প্ল্যান কেনা যাবে না।', // DRAFT
      badgeBn: 'ব্যাজ (বাংলা)', // DRAFT
      badgeEn: 'ব্যাজ (ইংরেজি)', // DRAFT
      limits: 'সীমা', // DRAFT
      limitsHelp: 'খালি রাখলে সীমা নেই।', // DRAFT
      feature: 'ফিচার', // DRAFT
      value: 'মান', // DRAFT
      period: 'সময়', // DRAFT
      enabled: 'চালু', // DRAFT
      unlimited: 'সীমাহীন', // DRAFT
      save: 'সেভ করো', // DOC (ADM-18)
      saving: 'সেভ হচ্ছে…', // DRAFT
      saved: 'সেভ হয়েছে। দাম বদলালে নতুন জমা দেওয়া পেমেন্টে প্রযোজ্য।', // DOC (ADM-18, wording DRAFT)
      create: 'প্ল্যান বানাও', // DRAFT
      preview: 'শিক্ষার্থীর প্রাইসিং পাতায় যেমন দেখাবে', // DOC (ADM-18)
      freeNote: 'ফ্রি প্ল্যান: দাম, মেয়াদ আর অবস্থা বদলানো যায় না।', // DRAFT
      failed: 'প্ল্যানটা আনা যায়নি', // DRAFT
      reference: 'রেফারেন্স', // DRAFT
      loading: 'প্ল্যান লোড হচ্ছে', // DRAFT
      periods: { DAY: 'প্রতিদিন', MONTH: 'প্রতি মাসে', ENTITLEMENT: 'পুরো মেয়াদে', NONE: 'সময় নেই' }, // DRAFT
      features: {
        GUEST_EXPLANATION_VIEWS: 'অতিথির ব্যাখ্যা দেখা', // DRAFT
        EXAMS_PER_DAY: 'দিনে পরীক্ষা', // DRAFT
        MODEL_TEST_ACCESS: 'মডেল টেস্ট', // DRAFT
        MISTAKE_PRACTICE_SESSIONS_PER_DAY: 'দিনে ভুল-প্র্যাকটিস সেশন', // DRAFT
        BOOKMARK_MAX: 'বুকমার্ক', // DRAFT
        CQ_ANSWER_VIEW: 'সৃজনশীলের উত্তর দেখা', // DRAFT
        ANALYTICS_ADVANCED: 'বিস্তারিত বিশ্লেষণ', // DRAFT
        PDF_PAPER_GENERATION: 'পিডিএফ প্রশ্নপত্র', // DRAFT
        TEACHER_PRIVATE_QUESTIONS_MAX: 'শিক্ষকের নিজস্ব প্রশ্ন', // DRAFT
        TEACHER_ONLINE_EXAMS_PER_MONTH: 'মাসে অনলাইন পরীক্ষা', // DRAFT
        PRACTICE_CHECKS_PER_DAY: 'দিনে অনুশীলনের উত্তর যাচাই', // DRAFT
      },
    },
    errors: {
      FORBIDDEN: 'এই কাজ তোমার জন্য না', // DRAFT
      NOT_FOUND: 'প্ল্যানটা পাওয়া যায়নি', // DRAFT
      BAD_REQUEST: 'তথ্য ঠিক নেই', // DRAFT
      INVALID_FIELDS: 'তথ্য ঠিক নেই', // DRAFT
      FIXED_END_IN_PAST: 'শেষ তারিখ আজকের আগে হতে পারবে না', // DOC (ADM-18, wording DRAFT)
      TERM_REQUIRED: 'মেয়াদ হয় দিনে, নয় নির্দিষ্ট তারিখে দাও — দুটো একসঙ্গে নয়', // DRAFT
      FREE_PLAN_RULES: 'ফ্রি প্ল্যানের দাম, মেয়াদ আর অবস্থা বদলানো যায় না', // DRAFT
      INVALID_PROMO:
        'অফার ঠিক নেই: পুরোনো দাম বর্তমান দামের চেয়ে বেশি হতে হবে, ব্যাজ ১–৪০ অক্ষরের, আর ফ্রি প্ল্যানে অফার চলে না', // DRAFT
      CODE_TAKEN: 'এই কোড আগেই আছে', // DRAFT
      failed: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।', // DOC (system.error)
    },
  },
  adminAccounts: {
    title: 'রিসিভিং অ্যাকাউন্ট', // DRAFT
    description: 'শিক্ষার্থীরা যে বিকাশ নম্বরে টাকা পাঠাবে। সবচেয়ে পুরোনো চালু অ্যাকাউন্টটা দেখানো হয়।', // DRAFT
    newButton: 'নতুন অ্যাকাউন্ট', // DOC (ADM-19)
    empty: 'কোনো রিসিভিং অ্যাকাউন্ট নেই — পেমেন্ট নেওয়া যাবে না', // DOC (ADM-19)
    failed: 'অ্যাকাউন্টের তালিকা আনা যায়নি', // DRAFT
    reference: 'রেফারেন্স', // DRAFT
    loading: 'অ্যাকাউন্ট লোড হচ্ছে', // DRAFT
    method: { BKASH_SEND_MONEY: 'বিকাশ সেন্ড মানি' }, // DRAFT
    active: 'চালু', // DRAFT
    inactive: 'বন্ধ', // DRAFT
    turnOff: 'বন্ধ করো', // DRAFT
    turnOn: 'চালু করো', // DRAFT
    edit: 'সম্পাদনা', // DRAFT
    drawerNew: 'নতুন রিসিভিং অ্যাকাউন্ট', // DRAFT
    drawerEdit: 'রিসিভিং অ্যাকাউন্ট সম্পাদনা', // DRAFT
    msisdn: 'বিকাশ নম্বর', // DRAFT
    label: 'লেবেল', // DRAFT
    labelHelp: 'নিজের মতো লেখো, যেমন "ব্যক্তিগত" বা "পিআরএ"।', // DRAFT
    isActive: 'চালু', // DRAFT
    save: 'সেভ করো', // DOC
    saving: 'সেভ হচ্ছে…', // DRAFT
    cancel: 'থাক', // DRAFT
    errors: {
      FORBIDDEN: 'এই কাজ তোমার জন্য না', // DRAFT
      NOT_FOUND: 'অ্যাকাউন্টটা পাওয়া যায়নি', // DRAFT
      BAD_REQUEST: 'তথ্য ঠিক নেই', // DRAFT
      INVALID_MSISDN: 'বিকাশ নম্বরটা ঠিক নেই (যেমন 01712345678)', // DRAFT
      failed: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।', // DOC (system.error)
    },
  },
  // <contentAdmin> P2-S9a (ADM-01, ADM-07, ADM-09..ADM-13, OV-21..OV-28). DRAFT: Bengali awaiting founder review.
  contentAdmin: {
    dashboard: {
      title: 'কনটেন্ট অগ্রগতি',
      tiles: {
        published: 'প্রকাশিত',
        draft: 'খসড়া',
        needsChapter: 'অধ্যায় নেই',
        withoutExplanation: 'ব্যাখ্যা নেই',
        openReports: 'খোলা রিপোর্ট',
        pendingPayments: 'অপেক্ষমাণ পেমেন্ট',
        importsInProgress: 'চলমান ইমপোর্ট',
        openDuplicates: 'সম্ভাব্য ডুপ্লিকেট',
      },
      bySubject: 'বিষয় ও পত্র অনুযায়ী',
      noQuestions: 'এখনো কোনো প্রশ্ন নেই',
      coverage: {
        title: 'বোর্ড ও বছর অনুযায়ী কভারেজ',
        hint: 'প্রতিটি ঘরে: সম্পূর্ণ পেপার / মোট পেপার',
        empty: 'এখনো কোনো বোর্ডের পেপার তৈরি হয়নি',
        link: 'পেপারগুলো দেখো',
        cell: '{body} {year}: {done}/{total}',
        board: 'বোর্ড',
      },
      activity: {
        title: 'গত ৭ দিনে সদস্যদের কাজ',
        empty: 'গত ৭ দিনে কোনো কাজ নেই',
        count: '{n}টি কাজ',
      },
    },
    list: {
      new: 'নতুন প্রশ্ন',
      shortcuts: 'কিবোর্ড: J/K সরাও · X বাছাই · Enter খোলো',
      readOnly: 'তুমি এখানে শুধু দেখতে পারো',
      selected: '{n}টি বাছাই করা',
      clearSelection: 'বাছাই মুছে দাও',
      selectRow: '{code} বাছাই করো',
      selectAll: 'এই পাতার সবগুলো বাছাই করো',
      edit: 'সম্পাদনা',
      active: 'এখন নির্বাচিত',
      filters: {
        status: 'অবস্থা',
        topic: 'টপিক',
        examOnly: 'শুধু পরীক্ষার জন্য',
        rights: 'অধিকার',
        yes: 'হ্যাঁ',
        no: 'না',
      },
      rights: {
        UNKNOWN: 'জানা নেই',
        ORIGINAL: 'নিজেদের লেখা',
        OFFICIAL_EXAM_PAPER: 'সরকারি পরীক্ষার পেপার',
        LICENSED: 'লাইসেন্স করা',
        TEACHER_OWNED: 'শিক্ষকের নিজের',
        THIRD_PARTY_UNLICENSED: 'তৃতীয় পক্ষের (লাইসেন্স ছাড়া)',
      },
      source: {
        BOARD_PAPER: 'বোর্ড পেপার',
        UNIVERSITY_PAPER: 'বিশ্ববিদ্যালয়ের পেপার',
        TEXTBOOK: 'পাঠ্যবই',
        GUIDE_BOOK: 'গাইড বই',
        TEST_PAPER: 'টেস্ট পেপার',
        TEAM_ORIGINAL: 'টিমের নিজের',
        OTHER: 'অন্যান্য',
      },
      bulk: {
        title: 'বাল্ক কাজ',
        publish: 'প্রকাশ করো',
        unpublish: 'প্রকাশ বন্ধ করো',
        archive: 'আর্কাইভ করো',
        mapChapter: 'অধ্যায় ঠিক করো',
        setRights: 'অধিকার ঠিক করো',
        chapter: 'অধ্যায়',
        topic: 'টপিক (ঐচ্ছিক)',
        mode: 'যেভাবে',
        add: 'আগেরগুলোর সাথে যোগ করো',
        replace: 'আগেরগুলো বদলে দাও',
        rightsStatus: 'অধিকারের অবস্থা',
        sourceType: 'সূত্রের ধরন',
        sourceNote: 'সূত্রের নোট',
        keep: 'বদলাবে না',
        run: 'চালাও',
        done: '{n}টি প্রশ্নে হয়ে গেছে',
        skipped: '{n}টি বাদ গেছে',
        undo: 'আনডু',
        viewAll: 'সব বাল্ক কাজ দেখো',
        failed: 'কাজটা হয়নি। আবার চেষ্টা করো।',
        nothing: 'কোনো প্রশ্নে বদল হয়নি',
        chapterUnusable: 'এই অধ্যায় এখন ব্যবহার করা যাবে না',
        forbidden: 'এটা করার অনুমতি তোমার নেই',
        tooMany: 'একবারে সর্বোচ্চ ১০০টি প্রশ্ন বাছাই করা যায়',
        confirmArchiveTitle: '{n}টি প্রশ্ন আর্কাইভ করবে?',
        confirmArchiveBody:
          'প্রশ্নগুলো শিক্ষার্থীদের কাছ থেকে সরে যাবে। কিছু মুছবে না; ২৪ ঘণ্টার মধ্যে আনডু করা যাবে।',
        confirm: 'নিশ্চিত করো',
        reason: {
          not_found: 'পাওয়া যায়নি',
          invalid_transition: 'এই অবস্থায় করা যায় না',
          not_publishable: 'প্রকাশের মতো সম্পূর্ণ নয়',
          verification_required: 'সেটিংসের প্রকাশ-নিয়ম পূরণ করে না',
          mapping_exists: 'এই অধ্যায়ে আগেই আছে',
          unchanged: 'বদলানোর কিছু নেই',
          changed_since: 'এরপর বদলানো হয়েছে',
          forbidden: 'অনুমতি নেই',
        },
      },
    },
    bulkPage: {
      title: 'গত ২৪ ঘণ্টার বাল্ক কাজ',
      empty: 'গত ২৪ ঘণ্টায় কোনো বাল্ক কাজ নেই',
      undo: 'আনডু',
      undone: 'আনডু হয়েছে',
      left: 'আর {h} ঘণ্টা আনডু করা যাবে',
      leftMinutes: 'আর {m} মিনিট আনডু করা যাবে',
      by: '{name}',
      you: 'তুমি',
      ago: '{when}',
      kind: {
        PUBLISH: '{n}টি প্রশ্ন প্রকাশ',
        UNPUBLISH: '{n}টি প্রশ্নের প্রকাশ বন্ধ',
        ARCHIVE: '{n}টি প্রশ্ন আর্কাইভ',
        MAP_CHAPTER: '{n}টি প্রশ্নে অধ্যায় যোগ',
        SET_RIGHTS: '{n}টি প্রশ্নে অধিকার ঠিক করা',
      },
      skippedNote: '{n}টি বাদ গিয়েছিল',
      undoDone: '{n}টি প্রশ্ন আগের অবস্থায় ফিরেছে',
      undoSkipped: '{n}টি ফেরানো যায়নি কারণ এরপর বদলানো হয়েছে',
      expired: '২৪ ঘণ্টা পার হয়ে গেছে, আর আনডু করা যাবে না',
      alreadyUndone: 'এটা আগেই আনডু হয়েছে',
      failed: 'আনডু হয়নি। আবার চেষ্টা করো।',
    },
    editor: {
      title: 'প্রশ্ন সম্পাদনা',
      newTitle: 'নতুন প্রশ্ন',
      back: 'প্রশ্নের প্রিভিউতে যাও',
      fromReports: 'রিপোর্ট থেকে এসেছ',
      tabs: {
        content: 'বিষয়বস্তু',
        mappings: 'অধ্যায়',
        appearances: 'কোথায় এসেছে',
        family: 'ভ্যারিয়েশন',
        versions: 'সংস্করণ',
        reports: 'রিপোর্ট',
        audit: 'ইতিহাস',
      },
      form: {
        stem: 'প্রশ্ন',
        language: 'ভাষা',
        langBn: 'বাংলা',
        langEn: 'ইংরেজি',
        difficulty: 'কঠিনতা',
        none: 'ঠিক করা নেই',
        EASY: 'সহজ',
        MEDIUM: 'মাঝারি',
        HARD: 'কঠিন',
        marks: 'নম্বর',
        mcqFormat: 'ধরন',
        STANDARD: 'সাধারণ',
        MULTIPLE_COMPLETION: 'বহুপদী সমাপ্তিসূচক',
        options: 'অপশন',
        option: 'অপশন {n}',
        correct: 'সঠিক উত্তর',
        markCorrect: 'অপশন {n} সঠিক',
        addOption: 'অপশন যোগ করো',
        removeOption: 'অপশন {n} সরাও',
        optionNote: 'এই অপশনের নোট (ঐচ্ছিক)',
        explanation: 'ব্যাখ্যা',
        concept: 'ধারণা',
        reasoning: 'যুক্তি',
        misconception: 'ভুল ধারণা',
        subQuestions: 'উপ-প্রশ্ন',
        subPrompt: 'প্রশ্ন',
        subMarks: 'নম্বর',
        subLevel: 'জ্ঞানের স্তর',
        subAnswer: 'উত্তর',
        stimulus: 'উদ্দীপক (এখানে শুধু দেখা যায়)',
        passage: 'উদ্দীপক',
        passageNone: 'উদ্দীপক ছাড়া',
        passageNew: 'নতুন উদ্দীপক',
        passageJoin: 'আরেক প্রশ্নের উদ্দীপকে যোগ দাও',
        passageTitle: 'উদ্দীপকের শিরোনাম (ঐচ্ছিক)',
        passageBody: 'উদ্দীপকের লেখা',
        passageCode: 'যে প্রশ্নের উদ্দীপক নেবে (কোড)',
        firstChapter: 'প্রথম অধ্যায় (ঐচ্ছিক)',
        cqOnlyNoPassage: 'সৃজনশীল প্রশ্নে আলাদা উদ্দীপক লাগে না — উদ্দীপক প্রশ্নের লেখাতেই থাকে।',
      },
      preview: {
        title: 'শিক্ষার্থী যেমন দেখবে',
        mobile: 'মোবাইল',
        full: 'পুরো প্রস্থ',
        loading: 'প্রিভিউ আসছে…',
        issues: 'এখানে ঠিক করতে হবে',
        fine: 'কোনো সমস্যা নেই',
        failed: 'প্রিভিউ আনা যায়নি। আবার চেষ্টা করো।',
        bijoy: 'এই লেখা বিজয় (ANSI) এনকোডিংয়ের মতো দেখাচ্ছে। আগে ইউনিকোডে বদলাও।',
        correctMark: 'সঠিক',
      },
      save: {
        button: 'নতুন সংস্করণ সেভ করো',
        draft: 'খসড়া সেভ করো',
        dialogTitle: 'নতুন সংস্করণ সেভ করো',
        kind: 'পরিবর্তনের ধরন',
        note: 'সংক্ষিপ্ত নোট (লিখতে হবে)',
        noteRequired: 'একটা ছোট নোট লেখো',
        liveHint: 'এই সংস্করণ সেভ করলেই শিক্ষার্থীরা এটা দেখবে। আগের সংস্করণ মুছবে না।',
        draftHint: 'প্রশ্নটি এখনো প্রকাশিত নয়, তাই শিক্ষার্থীরা কিছু দেখবে না।',
        closeReports: 'এই প্রশ্নের খোলা রিপোর্টগুলো “ঠিক করা হয়েছে” হিসেবে বন্ধ করো',
        confirm: 'সেভ করো',
        saved: 'সংস্করণ {n} সেভ হয়েছে',
        created: 'প্রশ্ন খসড়া হিসেবে সেভ হয়েছে',
        noChange: 'কিছু বদলানো হয়নি',
        conflict: 'অন্য কেউ আগে সেভ করেছেন — নতুন সংস্করণ দেখো',
        conflictOpen: 'নতুন সংস্করণ দেখো',
        invalid: 'কিছু অংশ ঠিক করতে হবে',
        forbidden: 'এটা করার অনুমতি তোমার নেই',
        failed: 'সেভ হয়নি। আবার চেষ্টা করো।',
        notFound: 'প্রশ্নটি পাওয়া যায়নি',
        stimulusInvalid: 'উদ্দীপক ঠিক নেই',
        chapterUnusable: 'অধ্যায়টি ব্যবহার করা যাবে না',
        unsaved: 'সেভ না করা পরিবর্তন আছে',
      },
      key: {
        title: 'সঠিক উত্তর বদলাচ্ছে',
        body: '{n}টি জমা দেওয়া পরীক্ষায় এই প্রশ্নে সংশোধনের নোটিশ দেখা যাবে। কারো নম্বর বদলাবে না।',
        zero: 'এখনো কোনো জমা দেওয়া পরীক্ষায় এই প্রশ্ন নেই। কারো নম্বর বদলাবে না।',
        confirm: 'বুঝেছি, সংশোধন করো',
        back: 'ফিরে যাও',
      },
      actions: {
        publish: 'প্রকাশ করো',
        unpublish: 'প্রকাশ বন্ধ করো',
        archive: 'আর্কাইভ করো',
        restore: 'আর্কাইভ থেকে ফিরিয়ে আনো',
        done: 'অবস্থা বদলেছে',
        notPublishable: 'প্রকাশের মতো সম্পূর্ণ নয়',
        verificationExplanation:
          'সেটিংসে “প্রকাশের আগে ব্যাখ্যা লাগবে” চালু আছে, কিন্তু এই প্রশ্নে ব্যাখ্যা নেই', // DRAFT
        verificationMapping:
          'সেটিংসে “প্রকাশের আগে অধ্যায় ম্যাপিং লাগবে” চালু আছে, কিন্তু এই প্রশ্ন কোনো অধ্যায়ে ম্যাপ করা নেই', // DRAFT
        verificationRequired: 'সেটিংসের প্রকাশ-নিয়ম এই প্রশ্ন পূরণ করে না', // DRAFT
        invalidTransition: 'এই অবস্থায় এটা করা যায় না',
      },
      meta: {
        title: 'অধিকার ও সূত্র',
        rightsStatus: 'অধিকারের অবস্থা',
        sourceType: 'সূত্রের ধরন',
        sourceNote: 'সূত্রের নোট',
        examOnly: 'শুধু পরীক্ষার জন্য (পাবলিক তালিকায় আসবে না)',
        examOnlyLocked: 'শুধু কনটেন্ট অ্যাডমিন এটা বদলাতে পারে',
        save: 'সেভ করো',
        saved: 'সেভ হয়েছে',
        hint: 'এগুলো সংস্করণ বানায় না। শুধু তথ্য হিসেবে রাখা হয়।',
      },
      mappings: {
        title: 'অধ্যায় ও টপিক',
        add: 'অধ্যায় যোগ করো',
        chapter: 'অধ্যায়',
        topic: 'টপিক (ঐচ্ছিক)',
        primary: 'মূল',
        makePrimary: 'মূল করো',
        remove: 'সরাও',
        none: 'এই প্রশ্ন এখনো কোনো অধ্যায়ে নেই',
        saved: 'অধ্যায় সেভ হয়েছে',
        exists: 'এই অধ্যায় আগেই আছে',
        failed: 'হয়নি। আবার চেষ্টা করো।',
      },
      appearances: {
        title: 'কোথায় এসেছে',
        add: 'পেপারে যোগ করো',
        source: 'পেপার',
        number: 'প্রশ্ন নম্বর',
        order: 'ক্রম',
        citation: 'সূত্র (ঐচ্ছিক)',
        remove: 'সরাও',
        edit: 'বদলাও', // DRAFT
        update: 'আপডেট করো', // DRAFT
        none: 'এই প্রশ্ন এখনো কোনো পেপারে যোগ করা হয়নি',
        noSources:
          'এই প্রশ্নের জন্য মানানসই কোনো পেপার নেই। কনটেন্ট অ্যাডমিন পেপার তৈরি করলে এখানে আসবে।',
        printed: 'ছাপা সংস্করণ {n}',
        saved: 'সেভ হয়েছে',
        exists: 'এই পেপারে আগেই আছে',
        sortTaken: 'এই ক্রম আরেকটি প্রশ্ন নিয়েছে',
        failed: 'হয়নি। আবার চেষ্টা করো।',
      },
      family: {
        title: 'ভ্যারিয়েশন গ্রুপ',
        none: 'এই প্রশ্ন কোনো গ্রুপে নেই',
        create: 'নতুন গ্রুপ বানাও',
        joinKey: 'গ্রুপের কী',
        join: 'গ্রুপে যোগ দাও',
        variantType: 'ভ্যারিয়েশনের ধরন',
        type: {
          EXACT_REPEAT: 'হুবহু পুনরাবৃত্তি',
          REWORDED: 'ভাষা বদলানো',
          OPTIONS_CHANGED: 'অপশন বদলানো',
          NUMBERS_CHANGED: 'সংখ্যা বদলানো',
          CONCEPT_SAME: 'একই ধারণা',
        },
        members: 'গ্রুপের প্রশ্ন',
        representative: 'প্রতিনিধি',
        makeRep: 'প্রতিনিধি করো',
        remove: 'গ্রুপ থেকে সরাও',
        warnExact: 'হুবহু পুনরাবৃত্তি হলে “কোথায় এসেছে” ব্যবহার করা ভালো।',
        saved: 'সেভ হয়েছে',
        notFound: 'এই কী-র কোনো গ্রুপ নেই',
        failed: 'হয়নি। আবার চেষ্টা করো।',
      },
      versions: {
        title: 'সংস্করণের ইতিহাস',
        current: 'বর্তমান',
        view: 'দেখো',
        compare: 'বর্তমানের সাথে তুলনা',
        restore: 'নতুন সংস্করণ হিসেবে ফিরিয়ে আনো',
        restoreTitle: 'সংস্করণ {n} ফিরিয়ে আনবে?',
        restoreBody: 'এর লেখা নতুন সংস্করণ হিসেবে সেভ হবে। আগের সংস্করণগুলো যেমন আছে তেমনই থাকবে।',
        diffTitle: 'সংস্করণ {a} ও {b}-এর তফাত',
        same: 'কোনো তফাত নেই',
        keyChanged: 'সঠিক উত্তর বদলেছে',
        by: 'লিখেছেন {name}',
        field: {
          stem: 'প্রশ্ন',
          option: 'অপশন {n}',
          concept: 'ব্যাখ্যা: ধারণা',
          reasoning: 'ব্যাখ্যা: যুক্তি',
          misconception: 'ব্যাখ্যা: ভুল ধারণা',
          sub: 'উপ-প্রশ্ন {label}',
          answer: 'উত্তর {label}',
        },
        before: 'আগে',
        after: 'পরে',
        kind: {
          INITIAL: 'প্রথম সংস্করণ',
          TYPO: 'বানান/টাইপো',
          ANSWER_KEY_CORRECTION: 'উত্তর সংশোধন',
          EXPLANATION: 'ব্যাখ্যা উন্নত',
          FORMATTING: 'ফরম্যাটিং',
          OTHER: 'অন্যান্য',
        },
        failed: 'তুলনা আনা যায়নি',
      },
      reports: {
        title: 'এই প্রশ্নের রিপোর্ট',
        none: 'কোনো রিপোর্ট নেই',
        versionLabel: 'সংস্করণ {n}',
        goQueue: 'রিপোর্টের তালিকায় যাও',
      },
      audit: {
        title: 'এই প্রশ্নে কী হয়েছে',
        none: 'এখনো কিছু নেই',
      },
    },
    duplicates: {
      title: 'সম্ভাব্য ডুপ্লিকেট',
      empty: 'কোনো সম্ভাব্য ডুপ্লিকেট নেই',
      similarity: 'মিল {n}',
      source: {
        IMPORT: 'ইমপোর্টের সময় ধরা পড়েছে',
        SCAN: 'সাপ্তাহিক স্ক্যানে ধরা পড়েছে',
      },
      left: 'বাম',
      right: 'ডান',
      open: 'প্রশ্নটি খোলো',
      same: 'একই প্রশ্ন',
      variant: 'ভ্যারিয়েশন',
      different: 'আলাদা প্রশ্ন',
      differentHint: '“আলাদা” বললে এই জোড়া আর কখনো দেখানো হবে না।',
      changed: 'বদলানো অংশ',
      chapters: 'অধ্যায়',
      appearances: 'কোথায় এসেছে',
      family: 'গ্রুপ',
      none: 'নেই',
      inExams: '{n}টি পরীক্ষায় ব্যবহার হয়েছে',
      merge: {
        title: 'দুটো প্রশ্ন এক করবে?',
        keep: 'কোনটা রাখবে?',
        keepOption: '{code} রাখো',
        effects: 'অন্যটির “কোথায় এসেছে” আর অধ্যায় এটাতে চলে আসবে, আর অন্যটি আর্কাইভ হবে। কিছু মুছবে না।',
        confirm: 'এক করো',
        onlyAdmin: 'এক করা শুধু কনটেন্ট অ্যাডমিন করতে পারে',
        blocked: {
          type_mismatch: 'একটা বহুনির্বাচনি আর একটা সৃজনশীল — এক করা যায় না',
          stimulus_member: 'উদ্দীপকের অংশ হওয়া প্রশ্ন এক করা যায় না',
          exam_references_both: 'দুটোই পরীক্ষায় ব্যবহার হয়েছে — ভ্যারিয়েশন হিসেবে যোগ করো',
          has_exam_references:
            'যেটা আর্কাইভ হবে সেটা পরীক্ষায় ব্যবহার হয়েছে। অন্যটা রাখো, নয়তো ভ্যারিয়েশন হিসেবে যোগ করো।',
          survivor_archived: 'যেটা রাখবে সেটা আর্কাইভ করা',
        },
      },
      variantDialog: {
        title: 'ভ্যারিয়েশন হিসেবে যোগ করবে?',
        body: 'দুটো প্রশ্নই একই গ্রুপে যাবে। কোনোটাই বদলাবে না।',
        confirm: 'যোগ করো',
      },
      done: {
        MERGE: 'এক করা হয়েছে',
        VARIANT: 'ভ্যারিয়েশন হিসেবে যোগ হয়েছে',
        DISMISS: 'আলাদা হিসেবে রাখা হয়েছে',
      },
      error: {
        not_open: 'এই জোড়া আগেই দেখা হয়ে গেছে',
        not_found: 'জোড়াটি পাওয়া যায়নি',
        different_families: 'দুটো প্রশ্ন আলাদা গ্রুপে আছে। আগে একটাকে সরাও।',
        family_failed: 'গ্রুপে যোগ করা যায়নি',
        forbidden: 'এটা করার অনুমতি তোমার নেই',
        failed: 'হয়নি। আবার চেষ্টা করো।',
      },
      more: 'আরও দেখাও',
      count: '{n}টি জোড়া বাকি',
    },
    sources: {
      title: 'পরীক্ষার পেপার',
      new: 'নতুন বছরের পেপার তৈরি',
      filters: {
        body: 'বোর্ড',
        year: 'বছর',
        subject: 'বিষয়',
        paper: 'পত্র',
        status: 'অবস্থা',
        all: 'সব',
        active: 'চালু',
        archived: 'আর্কাইভ',
        incomplete: 'যেগুলোতে প্রশ্ন কম',
        apply: 'ফিল্টার করো',
        clear: 'ফিল্টার মুছে দাও',
      },
      columns: {
        body: 'বোর্ড',
        year: 'বছর',
        subject: 'বিষয় ও পত্র',
        section: 'অংশ',
        expected: 'প্রত্যাশিত',
        present: 'আছে',
        status: 'অবস্থা',
        actions: 'কাজ',
      },
      section: {
        MCQ: 'বহুনির্বাচনি',
        CQ: 'সৃজনশীল',
        COMBINED: 'একসাথে',
      },
      kind: {
        HSC_BOARD: 'এইচএসসি বোর্ড',
        SSC_BOARD: 'এসএসসি বোর্ড',
        ADMISSION: 'ভর্তি পরীক্ষা',
        TEST_EXAM: 'টেস্ট পরীক্ষা',
        MODEL_TEST: 'মডেল টেস্ট',
        OTHER: 'অন্যান্য',
      },
      expected: 'প্রত্যাশিত {n}',
      noExpected: 'প্রত্যাশিত সংখ্যা ঠিক করা নেই',
      complete: 'সম্পূর্ণ',
      incomplete: 'অসম্পূর্ণ',
      setCodeNone: 'সেট নেই (একটাই পেপার)',
      empty: 'এই ফিল্টারে কোনো পেপার নেই',
      emptyAll: 'এখনো কোনো পেপার তৈরি হয়নি',
      archive: 'আর্কাইভ করো',
      restore: 'ফিরিয়ে আনো',
      archived: 'আর্কাইভ করা',
      more: 'আরও দেখাও',
      saved: 'সেভ হয়েছে',
      failed: 'হয়নি। আবার চেষ্টা করো।',
      edit: 'বদলাও', // DRAFT
      newOne: 'একটি পেপার যোগ করো', // DRAFT
      form: {
        createTitle: 'নতুন পেপার', // DRAFT
        editTitle: 'পেপারের তথ্য বদলাও', // DRAFT
        body: 'বোর্ড বা সংস্থা', // DRAFT
        examDate: 'পরীক্ষার তারিখ (ঐচ্ছিক)', // DRAFT
        setCode: 'সেট কোড (ঐচ্ছিক)', // DRAFT
        unitCode: 'ইউনিট কোড (ঐচ্ছিক)', // DRAFT
        citation: 'সূত্র (ঐচ্ছিক)', // DRAFT
        noPaper: 'কোনো পত্র নয়', // DRAFT
        identity: 'বোর্ড, বছর, বিষয় আর অংশ এখানে বদলানো যায় না।', // DRAFT
        create: 'যোগ করো', // DRAFT
        save: 'সেভ করো', // DRAFT
        exists: 'এই পেপার আগেই আছে', // DRAFT
        boardSet: 'বোর্ডের পেপারে সেট কোড দেওয়া যায় না', // DRAFT
        invalid: 'তথ্য ঠিক নেই। যাচাই করে আবার দাও।', // DRAFT
        notFound: 'পেপারটা আর খুঁজে পাওয়া যায়নি', // DRAFT
        forbidden: 'এটা কনটেন্ট অ্যাডমিনের কাজ', // DRAFT
      },
      wizard: {
        title: 'নতুন বছরের পেপার তৈরি',
        year: 'পরীক্ষার বছর',
        kind: 'পরীক্ষার ধরন',
        boards: 'বোর্ড',
        allNine: 'নয়টি বোর্ড একসাথে বাছাই',
        papers: 'পত্র ও অংশ',
        expectedCount: 'প্রত্যাশিত প্রশ্ন সংখ্যা (ঐচ্ছিক)',
        session: 'সেশন (ঐচ্ছিক)',
        boardNote: 'বোর্ডের পেপারে সেট কোড থাকে না — একটা পেপারের একটাই রেকর্ড।',
        preview: 'প্রিভিউ দেখো',
        back: 'পিছনে',
        create: 'তৈরি করো',
        willCreate: '{n}টি নতুন পেপার তৈরি হবে',
        existing: '{n}টি আগে থেকেই আছে, সেগুলো বাদ যাবে',
        existingList: 'আগে থেকেই আছে',
        done: '{n}টি পেপার তৈরি হয়েছে',
        skippedAfter: '{n}টি আগে থেকেই ছিল',
        tooMany: 'একবারে সর্বোচ্চ ৫০০টি পেপার তৈরি করা যায়',
        pickSomething: 'অন্তত একটা বোর্ড আর একটা পত্র বেছে নাও',
        archivedItem: 'আর্কাইভ করা বোর্ড বা পত্রে পেপার তৈরি করা যায় না',
        failed: 'হয়নি। আবার চেষ্টা করো।',
        creating: 'তৈরি হচ্ছে…',
      },
    },
  },
  // </contentAdmin>
  // <adminPlatform> — P2-S9b: ADM-20, ADM-21, ADM-22, ADM-25, ADM-26, OV-29..OV-32, OV-44. Bengali is a DRAFT for founder review.
  adminPlatform: {
    common: {
      loading: 'লোড হচ্ছে', // DRAFT
      failed: 'পাতাটা লোড করা যায়নি', // DRAFT
      reference: 'রেফারেন্স', // DRAFT
      cancel: 'বাদ দাও', // DRAFT
      working: 'হচ্ছে…', // DRAFT
      save: 'সেভ করো', // DRAFT
      more: 'আরও দেখাও', // DRAFT
      apply: 'ফিল্টার করো', // DRAFT
      all: 'সব', // DRAFT
      never: 'কখনো না', // DRAFT
      you: 'তুমি', // DRAFT
      back: 'পিছনে যাও', // DRAFT
      saved: 'সেভ হয়েছে', // DRAFT
      errors: {
        FORBIDDEN: 'এই কাজ তোমার জন্য না', // DRAFT
        NOT_FOUND: 'খুঁজে পাওয়া যায়নি', // DRAFT
        BAD_REQUEST: 'তথ্য ঠিক নেই। যাচাই করে আবার দাও।', // DRAFT
        LAST_SUPER_ADMIN: 'শেষ সুপার অ্যাডমিনকে সরানো যায় না', // DRAFT
        CANNOT_CHANGE_OWN_SUPER_ADMIN: 'নিজের সুপার অ্যাডমিন ভূমিকা নিজে সরানো যায় না', // DRAFT
        SUPER_ADMIN_PROTECTED: 'সুপার অ্যাডমিনকে সাসপেন্ড করা যায় না। আগে ভূমিকা সরাও।', // DRAFT
        STUDENT_ROLE_REQUIRED: 'শিক্ষার্থী ভূমিকা সবার থাকে, সরানো যায় না', // DRAFT
        INVALID_SUBJECT: 'একটা বিষয় আর খুঁজে পাওয়া যায়নি। পাতা রিফ্রেশ করো।', // DRAFT
        NOT_EDITOR: 'বিষয় ঠিক করা যায় শুধু কনটেন্ট এডিটরের', // DRAFT
        INVALID_WINDOW: 'শেষের সময় শুরুর পরে হতে হবে', // DRAFT
        ARCHIVED: 'আর্কাইভ করা নোটিশ বদলানো যায় না। আগে ফিরিয়ে আনো।', // DRAFT
        BAD_TRANSITION: 'নোটিশের অবস্থা এর মধ্যেই বদলে গেছে। পাতা রিফ্রেশ করো।', // DRAFT
        INVALID_VALUE: 'মানটা অনুমোদিত সীমার বাইরে', // DRAFT
        LOCKED: 'এই সুইচ এখনো চালু করা যায় না', // DRAFT
        UNKNOWN_SETTING: 'এই সেটিং নেই', // DRAFT
        failed: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।', // DOC (system.error)
      },
    },
    users: {
      title: 'ব্যবহারকারী', // DRAFT
      description: 'ইমেইল আংশিক দেখানো হয়। পুরো ইমেইল দেখতে ব্যবহারকারীকে খোলো।', // DRAFT
      searchLabel: 'খোঁজো', // DRAFT
      searchHelp: 'নাম, ইমেইলের অংশ বা ৬ অক্ষরের রেফারেন্স কোড', // DRAFT
      roleLabel: 'ভূমিকা', // DRAFT
      statusLabel: 'অবস্থা', // DRAFT
      loading: 'ব্যবহারকারী লোড হচ্ছে', // DRAFT
      failed: 'ব্যবহারকারীদের তালিকা আনা যায়নি', // DRAFT
      empty: 'এখনো কোনো ব্যবহারকারী নেই', // DRAFT
      emptyFiltered: 'এই ফিল্টারে কেউ নেই', // DRAFT
      plan: 'প্ল্যান', // DRAFT
      freePlan: 'ফ্রি', // DRAFT
      joined: 'যোগ দিয়েছে {date}', // DRAFT
      status: { ACTIVE: 'সক্রিয়', SUSPENDED: 'সাসপেন্ড করা', DELETED: 'মুছে ফেলার অনুরোধ' }, // DRAFT
    },
    detail: {
      back: 'ব্যবহারকারীর তালিকা', // DRAFT
      loading: 'ব্যবহারকারীর তথ্য লোড হচ্ছে', // DRAFT
      failed: 'ব্যবহারকারীর তথ্য আনা যায়নি', // DRAFT
      emailNote: 'পুরো ইমেইল শুধু অ্যাডমিন আর সুপার অ্যাডমিন দেখতে পান।', // DRAFT
      selfNote: 'এটা তোমার নিজের অ্যাকাউন্ট।', // DRAFT
      suspendedBanner: 'এই অ্যাকাউন্ট সাসপেন্ড করা আছে। সাইন ইন করতে পারছে না।', // DRAFT
      deletedBanner: 'এই ব্যবহারকারী অ্যাকাউন্ট মুছে ফেলার অনুরোধ করেছে।', // DRAFT
      sections: {
        profile: 'প্রোফাইল', // DRAFT
        roles: 'ভূমিকা', // DRAFT
        subjects: 'এডিটরের বিষয়', // DRAFT
        entitlements: 'সদস্যতা', // DRAFT
        payments: 'সাম্প্রতিক পেমেন্ট', // DRAFT
        sessions: 'সক্রিয় সেশন', // DRAFT
        audit: 'সাম্প্রতিক অডিট', // DRAFT
      },
      email: 'ইমেইল', // DRAFT
      verified: 'যাচাই করা', // DRAFT
      unverified: 'যাচাই হয়নি', // DRAFT
      reference: 'রেফারেন্স কোড', // DRAFT
      hscYear: 'এইচএসসি ব্যাচ', // DRAFT
      language: 'ভাষা', // DRAFT
      languages: { BN: 'বাংলা', EN: 'English' }, // DRAFT
      joined: 'যোগ দিয়েছে', // DRAFT
      deleteRequested: 'মুছে ফেলার অনুরোধ', // DRAFT
      grantedBy: '{name} দিয়েছে · {date}', // DRAFT
      grantedBySystem: 'সিস্টেম · {date}', // DRAFT
      subjectsAll: 'সব বিষয়ে কাজ করতে পারে — কোনো সীমা দেওয়া নেই', // DRAFT
      subjectsNotEditor: 'এই ব্যবহারকারী কনটেন্ট এডিটর না', // DRAFT
      noEntitlements: 'কোনো সদস্যতা নেই — ফ্রি প্ল্যান', // DRAFT
      entStatus: { inEffect: 'চালু', ended: 'মেয়াদ শেষ', revoked: 'বাতিল' }, // DRAFT
      window: '{from} – {to}', // DRAFT
      noPayments: 'এখনো কোনো পেমেন্ট নেই', // DRAFT
      noSessions: 'এখন কোনো সক্রিয় সেশন নেই', // DRAFT
      sessionLine: 'শুরু {created} · মেয়াদ {expires}', // DRAFT
      noAudit: 'এই ব্যবহারকারীর নামে কোনো অডিট এন্ট্রি নেই', // DRAFT
      auditLine: '{who} · {date}', // DRAFT
      systemActor: 'সিস্টেম', // DRAFT
      editRoles: 'ভূমিকা বদলাও', // DRAFT
      suspend: 'সাসপেন্ড করো', // DRAFT
      restore: 'সাসপেন্ড তুলে নাও', // DRAFT
      grant: 'সদস্যতা দাও', // DRAFT
      revoke: 'বাতিল', // DRAFT
      viewAudit: 'সব অডিট দেখো', // DRAFT
    },
    access: {
      title: 'ভূমিকা বদলাও', // DRAFT (OV-31)
      body: 'সেভ করার সঙ্গে সঙ্গে নতুন অনুমতি চালু হবে। প্রতিটা বদল অডিট লগে থাকবে।', // DRAFT
      rolesLegend: 'স্টাফ ভূমিকা', // DRAFT
      studentNote: 'শিক্ষার্থী ভূমিকা সবার থাকে, সেটা এখানে বদলায় না।', // DRAFT
      selfSuperAdmin: 'নিজের সুপার অ্যাডমিন ভূমিকা নিজে সরানো যায় না।', // DRAFT
      subjectsLegend: 'কনটেন্ট এডিটর যে বিষয়গুলোতে কাজ করবে', // DRAFT
      subjectsHelp: 'কোনো বিষয় না বাছলে এডিটর সব বিষয়ে কাজ করতে পারবে।', // DRAFT
      subjectsAllWarn: 'কোনো বিষয় বাছা নেই: এই এডিটর সব বিষয়ে কাজ করতে পারবে।', // DRAFT
      removeWarn: 'কোনো স্টাফ ভূমিকা সরালে এই ব্যবহারকারী সব ডিভাইস থেকে সাইন-আউট হবে।', // DRAFT
      reasonLabel: 'কারণ (ঐচ্ছিক)', // DRAFT
      confirm: 'সেভ করো', // DRAFT
      noChange: 'কিছুই বদলায়নি', // DRAFT
    },
    suspend: {
      suspendTitle: 'ব্যবহারকারীকে সাসপেন্ড করো', // DRAFT (OV-32)
      suspendBody:
        'সব ডিভাইস থেকে সঙ্গে সঙ্গে সাইন-আউট হবে আর সাইন ইন করতে পারবে না। কারণটা অডিট লগে থাকবে।', // DRAFT
      suspendConfirm: 'সাসপেন্ড করো', // DRAFT
      restoreTitle: 'সাসপেন্ড তুলে নাও', // DRAFT
      restoreBody: 'আবার সাইন ইন করতে পারবে। আগের সেশন ফিরবে না, নতুন করে সাইন ইন করতে হবে।', // DRAFT
      restoreConfirm: 'সাসপেন্ড তুলে নাও', // DRAFT
      reasonLabel: 'কারণ', // DRAFT
      superAdminNote:
        'সুপার অ্যাডমিনকে সাসপেন্ড করা যায় না। আগে “ভূমিকা বদলাও” থেকে সুপার অ্যাডমিন ভূমিকা সরাও।', // DRAFT
    },
    notices: {
      title: 'নোটিশ', // DRAFT
      description: 'ড্রাফট শুধু অ্যাডমিনরা দেখেন। প্রকাশ করলে নির্ধারিত সময়ে নির্ধারিত শ্রোতারা দেখবে।', // DRAFT
      newButton: 'নতুন নোটিশ', // DRAFT
      statusLabel: 'অবস্থা', // DRAFT
      status: { DRAFT: 'ড্রাফট', PUBLISHED: 'প্রকাশিত', ARCHIVED: 'আর্কাইভ করা' }, // DRAFT
      live: 'এখন দেখা যাচ্ছে', // DRAFT
      pinned: 'পিন করা', // DRAFT
      audience: {
        ALL: 'সবাই', // DRAFT
        STUDENTS: 'শিক্ষার্থী', // DRAFT
        TEACHERS: 'শিক্ষক', // DRAFT
        PREMIUM: 'প্রিমিয়াম সদস্য', // DRAFT
        HSC_YEAR: 'এইচএসসি {year} ব্যাচ', // DRAFT
      },
      from: '{from} থেকে', // DRAFT
      range: '{from} – {to}', // DRAFT
      loading: 'নোটিশ লোড হচ্ছে', // DRAFT
      failed: 'নোটিশের তালিকা আনা যায়নি', // DRAFT
      empty: 'এখনো কোনো নোটিশ নেই', // DRAFT
      emptyFiltered: 'এই অবস্থায় কোনো নোটিশ নেই', // DRAFT
      edit: 'সম্পাদনা', // DRAFT
      publish: 'প্রকাশ করো', // DRAFT
      archive: 'আর্কাইভ করো', // DRAFT
      restore: 'ড্রাফটে ফিরিয়ে আনো', // DRAFT
      archiveHint: 'আর্কাইভ করলে শিক্ষার্থীরা আর দেখবে না। পরে ড্রাফটে ফিরিয়ে আনা যায়।', // DRAFT
      drawer: {
        newTitle: 'নতুন নোটিশ', // DRAFT (OV-30)
        editTitle: 'নোটিশ সম্পাদনা', // DRAFT
        titleLabel: 'শিরোনাম', // DRAFT
        bodyLabel: 'বার্তা', // DRAFT
        bodyHelp: 'সাদামাটা লেখা। সর্বোচ্চ ২০০০ অক্ষর।', // DRAFT
        audienceLabel: 'কারা দেখবে', // DRAFT
        hscYearLabel: 'এইচএসসি ব্যাচের সাল', // DRAFT
        hscYearHelp: 'যেমন ২০২৬', // DRAFT
        startsLabel: 'শুরু', // DRAFT
        startsHelp: 'ফাঁকা রাখলে এখনই শুরু। ঢাকার সময়।', // DRAFT
        endsLabel: 'শেষ', // DRAFT
        endsHelp: 'ফাঁকা রাখলে শেষ হবে না। ঢাকার সময়।', // DRAFT
        pinLabel: 'পিন করো', // DRAFT
        pinHelp: 'পিন করা নোটিশ তালিকার উপরে থাকে।', // DRAFT
        saveDraft: 'ড্রাফট হিসেবে সেভ করো', // DRAFT
        savePublish: 'সেভ করে প্রকাশ করো', // DRAFT
        save: 'সেভ করো', // DRAFT
        cancel: 'বাদ দাও', // DRAFT
        discardTitle: 'বদল ফেলে দেবে?', // DRAFT
        discardBody: 'সেভ না করা বদল হারিয়ে যাবে।', // DRAFT
        discardConfirm: 'ফেলে দাও', // DRAFT
        keepEditing: 'লিখতে থাকো', // DRAFT
      },
    },
    settings: {
      title: 'সেটিংস', // DRAFT
      description: 'প্রতিটা বদল অডিট লগে থাকে। সেভ করার আগে নিশ্চিত করতে বলা হবে।', // DRAFT
      loading: 'সেটিংস লোড হচ্ছে', // DRAFT
      failed: 'সেটিংস আনা যায়নি', // DRAFT
      groups: {
        guest: 'গেস্ট সীমা', // DRAFT
        access: 'ফ্রি প্রিভিউ ও ফেয়ার-ইউজ', // DRAFT
        exam: 'পরীক্ষার ডিফল্ট', // DRAFT
        search: 'সার্চ', // DRAFT
        engagement: 'এনগেজমেন্ট', // DRAFT
        payments: 'পেমেন্ট', // DRAFT
        pdf: 'পিডিএফ', // DRAFT
        notices: 'নোটিশ', // DRAFT
        verification: 'প্রকাশের ভেরিফিকেশন সুইচ', // DRAFT
      },
      groupEmpty: 'এখনো কোনো কিছু এই গ্রুপের সেটিং পড়ে না, তাই এখানে কিছু নেই।', // DRAFT
      verificationNote:
        'সুইচ চালু থাকলে নিয়ম পূরণ না করা প্রশ্ন প্রকাশ করা যায় না (একটা একটা করে, বাল্কে বা আর্কাইভ থেকে ফিরিয়ে আনলেও)। যেসব প্রশ্ন আগে থেকেই প্রকাশিত, সেগুলো নিজে থেকে আনপাবলিশ হয় না।', // DRAFT
      keys: {
        guestRevealsPerDay: {
          label: 'গেস্টের দৈনিক উত্তর দেখার সীমা', // DRAFT
          help: 'একজন গেস্ট একদিনে কতগুলো প্রশ্নের উত্তর দেখতে পারবে।', // DRAFT
        },
        guestPracticeQuestionsPerDay: {
          label: 'গেস্টের দৈনিক অনুশীলনের প্রশ্ন', // DRAFT
          help: 'একজন গেস্ট একদিনে কতগুলো অনুশীলনের প্রশ্ন পাবে।', // DRAFT
        },
        guestRevealsPerIpRangePerDay: {
          label: 'একই আইপি রেঞ্জ থেকে দৈনিক উত্তর দেখা', // DRAFT
          help: 'একটা আইপি রেঞ্জ থেকে সব গেস্ট মিলে দিনে সর্বোচ্চ কতবার উত্তর দেখতে পারবে।', // DRAFT
        },
        defaultFreeChapterPreviewPercent: {
          label: 'অধ্যায়ের ফ্রি প্রিভিউ (ডিফল্ট শতাংশ)', // DRAFT
          help: 'অধ্যায়ে আলাদা করে ঠিক না করা থাকলে গেস্ট ও ফ্রি স্টুডেন্ট অধ্যায়ের প্রশ্নের এই শতাংশ খুলতে পারবে (কমপক্ষে ৩টি)। ১০০ মানে পুরো অধ্যায় ফ্রি।', // DRAFT
        },
        premiumDailyExamFairUseCap: {
          label: 'প্রিমিয়ামের দৈনিক পরীক্ষার ফেয়ার-ইউজ সীমা', // DRAFT
          help: 'প্রিমিয়াম স্টুডেন্ট একদিনে এর বেশি পরীক্ষা শুরু করতে পারবে না। কোনো পেজে বা প্ল্যানে এটা দেখানো হয় না।', // DRAFT
        },
        dailyDistinctQuestionCap: {
          label: 'দৈনিক আলাদা প্রশ্ন দেখার ফেয়ার-ইউজ সীমা', // DRAFT
          help: 'একটা অ্যাকাউন্ট একদিনে এতগুলো আলাদা প্রশ্ন দেখলে অ্যাকাউন্টটা চুপচাপ রিভিউয়ের জন্য চিহ্নিত হয় এবং গতি ১০% এ নামে। ব্যান হয় না; কিছু দেখানোও হয় না।', // DRAFT
        },
        graceSeconds: {
          label: 'পরীক্ষার গ্রেস সময় (সেকেন্ড)', // DRAFT
          help: 'সময় শেষের ঠিক আগে পাঠানো উত্তর নেটওয়ার্কের দেরিতে পৌঁছালে কতক্ষণ পর্যন্ত মেনে নেওয়া হবে।', // DRAFT
        },
        unrankedLateSyncSeconds: {
          label: 'র‍্যাঙ্কবিহীন পরীক্ষায় দেরিতে সিঙ্কের সময় (সেকেন্ড)', // DRAFT
          help: 'অফলাইনে দেওয়া উত্তর সময়ের পর কতক্ষণ পর্যন্ত সিঙ্ক করা যাবে।', // DRAFT
        },
        practiceSessionSize: {
          label: 'অনুশীলন সেশনের প্রশ্নসংখ্যা', // DRAFT
          help: 'একটা অনুশীলন সেশনে ডিফল্টভাবে কয়টা প্রশ্ন থাকবে।', // DRAFT
        },
        searchWordSimilarityThreshold: {
          label: 'সার্চের শব্দ-মিলের সীমা', // DRAFT
          help: 'যত বাড়াবে সার্চ তত কড়া হবে, ফলাফল কমবে। ০.৩৫ ডিফল্ট।', // DRAFT
        },
        mistakeMasteryStreak: {
          label: 'ভুল প্রশ্ন আয়ত্ত হতে পরপর সঠিক উত্তর', // DRAFT
          help: 'ভুল করা প্রশ্ন এতবার পরপর ঠিক করলে আয়ত্ত ধরা হয়। একবার ভুল হলে গোনা আবার শুরু।', // DRAFT
        },
        pendingPaymentsMax: {
          label: 'একজনের সর্বোচ্চ পেন্ডিং পেমেন্ট', // DRAFT
          help: 'এর বেশি পেন্ডিং থাকলে নতুন পেমেন্ট জমা নেওয়া হবে না।', // DRAFT
        },
        paymentVerificationEta: {
          label: 'পেমেন্ট যাচাইয়ের আনুমানিক সময়', // DRAFT
          help: 'চেকআউটে যে বাক্য দেখানো হবে, যেমন “সাধারণত ২৪ ঘণ্টার মধ্যে”। ফাঁকা রাখলে কিছু দেখানো হবে না।', // DRAFT
        },
        requireExplanationToPublish: {
          label: 'প্রকাশের আগে ব্যাখ্যা লাগবে', // DRAFT
          help: 'ব্যাখ্যা ছাড়া MCQ প্রকাশ করা যাবে না।', // DRAFT
        },
        requireChapterMappingToPublish: {
          label: 'প্রকাশের আগে অধ্যায় ম্যাপিং লাগবে', // DRAFT
          help: 'কোনো অধ্যায়ে ম্যাপ না করা প্রশ্ন প্রকাশ করা যাবে না।', // DRAFT
        },
        requireHumanCheckToPublish: {
          label: 'প্রকাশের আগে মানুষের যাচাই লাগবে', // DRAFT
          help: 'যাচাই না হওয়া বা শুধু এআই-ট্রায়াজ হওয়া প্রশ্ন প্রকাশ করা যাবে না। চালু করার ব্যবস্থা পরে আসবে।', // DRAFT
        },
        requireReviewBeforePublish: {
          label: 'প্রকাশের আগে রিভিউ লাগবে', // DRAFT
          help: 'রিভিউয়ার না দেখলে প্রকাশ করা যাবে না।', // DRAFT
        },
      },
      defaultIs: 'ডিফল্ট: {value}', // DRAFT
      isDefault: 'ডিফল্টে আছে', // DRAFT
      lastChange: 'শেষ বদল: {who}, {date}', // DRAFT
      neverChanged: 'কখনো বদলানো হয়নি', // DRAFT
      storedInvalid: 'সংরক্ষিত মানটা সীমার বাইরে, তাই ডিফল্ট চলছে।', // DRAFT
      noValue: 'কিছু নেই', // DRAFT
      on: 'চালু', // DRAFT
      off: 'বন্ধ', // DRAFT
      range: 'সীমা: {min} – {max}', // DRAFT
      maxLength: 'সর্বোচ্চ {n} অক্ষর', // DRAFT
      change: 'বদলাও', // DRAFT
      notEnforced: 'এখনো প্রকাশে বাধা দেয় না', // DRAFT
      locked: 'রিভিউ ব্যবস্থা পরের ধাপে আসবে, তাই এটা এখন চালু করা যায় না।', // DRAFT
      lockedHuman:
        'প্রশ্নকে “মানুষ যাচাই করেছে” চিহ্নিত করার কোনো স্ক্রিন এখনো নেই। চালু করলে সম্পাদকের বানানো সব প্রশ্ন আটকে যেত, তাই এটা এখন চালু করা যায় না।', // DRAFT
      impactNow: 'এখন {n}টি প্রকাশিত প্রশ্ন এই নিয়ম পূরণ করে না', // DRAFT
      impactNone: 'সব প্রকাশিত প্রশ্ন এই নিয়ম পূরণ করে', // DRAFT
      dialog: {
        title: 'সেটিং বদলাবে?', // DRAFT (OV-29)
        now: 'এখন', // DRAFT
        next: 'নতুন মান', // DRAFT
        valueLabel: 'নতুন মান', // DRAFT
        switchLabel: 'চালু রাখো', // DRAFT
        textEmpty: 'ফাঁকা রাখলে কিছু দেখানো হবে না', // DRAFT
        checking: 'প্রভাব গুনে দেখা হচ্ছে…', // DRAFT
        impactTitle: 'চালু করলে {n}টি প্রকাশিত প্রশ্ন এই নিয়ম পূরণ করবে না', // DRAFT
        impactNone: 'সব প্রকাশিত প্রশ্ন এই নিয়ম পূরণ করে', // DRAFT
        impactSafe: 'কোনো প্রশ্ন নিজে থেকে আনপাবলিশ হবে না।', // DRAFT
        unchanged: 'মানটা আগের মতোই আছে', // DRAFT
        confirm: 'সেভ করো', // DRAFT
        reset: 'ডিফল্টে ফেরাও', // DRAFT
        previewFailed: 'প্রভাব গোনা যায়নি। আবার চেষ্টা করো।', // DRAFT
      },
    },
    audit: {
      title: 'অডিট লগ', // DRAFT
      descriptionAll: 'সবার কাজের ইতিহাস। এটা শুধু পড়া যায়, বদলানো যায় না।', // DRAFT
      descriptionOwn: 'এখানে শুধু তোমার নিজের কাজ দেখা যাবে।', // DRAFT
      actorLabel: 'কে করেছে', // DRAFT
      allActors: 'সবাই', // DRAFT
      entityLabel: 'প্রশ্ন বা আইডি', // DRAFT
      entityHelp: 'প্রশ্নের কোড (Q…) বা যেকোনো আইডি', // DRAFT
      actionLabel: 'কাজের নাম', // DRAFT
      actionHelp: 'নামের শুরু, যেমন question. বা user.', // DRAFT
      from: 'শুরুর তারিখ', // DRAFT
      to: 'শেষ তারিখ', // DRAFT
      apply: 'ফিল্টার করো', // DRAFT
      export: 'CSV এক্সপোর্ট', // DRAFT
      exportNote: 'শুধু সুপার অ্যাডমিন পারেন। এক্সপোর্টও অডিট লগে থাকে। সর্বোচ্চ ৫০,০০০ সারি।', // DRAFT
      loading: 'অডিট লগ লোড হচ্ছে', // DRAFT
      failed: 'অডিট লগ আনা যায়নি', // DRAFT
      empty: 'এখনো কোনো এন্ট্রি নেই', // DRAFT
      emptyFiltered: 'এই ফিল্টারে কোনো এন্ট্রি নেই', // DRAFT
      system: 'সিস্টেম', // DRAFT
      entity: 'বিষয়', // DRAFT
      open: 'খোলো', // DRAFT
      details: 'আগে-পরে দেখো', // DRAFT
      before: 'আগে', // DRAFT
      after: 'পরে', // DRAFT
      nothing: 'কিছু নেই', // DRAFT
    },
    shortcuts: {
      title: 'কীবোর্ড শর্টকাট', // DRAFT (OV-44)
      button: 'কীবোর্ড শর্টকাট (?)', // DRAFT
      intro: 'লেখার ঘরে টাইপ করার সময় বা কোনো ডায়ালগ খোলা থাকলে শর্টকাট কাজ করে না।', // DRAFT
      general: 'সব জায়গায়', // DRAFT
      questionList: 'প্রশ্নের তালিকায়', // DRAFT
      help: 'এই তালিকা খোলো', // DRAFT
      dismiss: 'খোলা ডায়ালগ বা ড্রয়ার বন্ধ করো', // DRAFT
      next: 'পরের সারি', // DRAFT
      prev: 'আগের সারি', // DRAFT
      select: 'সারি বাছাই করো বা বাদ দাও', // DRAFT
      openRow: 'সারি খোলো', // DRAFT
      close: 'বন্ধ করো', // DRAFT
    },
  },
  // </adminPlatform>
  system: {
    notFound: { title: 'এই পাতাটা খুঁজে পাওয়া যায়নি' }, // DOC
    forbidden: {
      title: 'এই পাতাটা তোমার জন্য না', // DOC
      needsContentAdmin: 'এটা কনটেন্ট অ্যাডমিনের কাজ', // DOC
      needsAdmin: 'এটা অ্যাডমিনের কাজ',
      needsSuperAdmin: 'এটা সুপার অ্যাডমিনের কাজ',
      needsStaff: 'এটা শুধু কনটেন্ট টিমের জন্য',
    },
    error: { title: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।' }, // DOC
  },
} as const;
