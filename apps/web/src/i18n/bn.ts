// Bengali UI copy (PRD C.14, DESIGN_SYSTEM §6: তুমি form, short, no blame).
//   // DOC    = taken verbatim from the PRD / UI_PAGE_INVENTORY / DESIGN_SYSTEM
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
    suspended: 'এই অ্যাকাউন্টটি এখন ব্যবহার করা যাচ্ছে না। সাহায্যের জন্য যোগাযোগ করো:',
    accountNotLinked:
      'এই ইমেইলে আগেই পাসওয়ার্ড দিয়ে অ্যাকাউন্ট খোলা আছে। আগে পাসওয়ার্ড দিয়ে সাইন ইন করো।',
    resetRequired:
      'নিরাপত্তার জন্য তোমার পাসওয়ার্ড বদলাতে হবে। “পাসওয়ার্ড ভুলে গেছ?” থেকে নতুন পাসওয়ার্ড দাও।',
    offline: 'সাইন ইন করতে নেট লাগবে', // DOC
    genericError: 'সাইন ইন হয়নি। একটু পরে আবার চেষ্টা করো।',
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
