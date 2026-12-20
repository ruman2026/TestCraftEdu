// Bengali UI copy (PRD C.14, DESIGN_SYSTEM §6: তুমি form, short, no blame).
//   // DOC    = taken verbatim from the PRD / UI_PAGE_INVENTORY / DESIGN_SYSTEM
//   // DRAFT  = written for P1-S2, NOT yet approved. Review at Gate 1 sign-off.
export const bn = {
  app: { name: 'TestCraftEdu', placeholder: 'শীঘ্রই আসছে' },
  common: {
    retry: 'আবার চেষ্টা করো', // DOC
    home: 'হোমে যাও', // DOC
    adminHome: 'অ্যাডমিন হোম', // DOC
    reference: 'রেফারেন্স', // DOC
    working: 'হচ্ছে…', // DOC (§4.1 loading label)
    cancel: 'বাদ দাও', // DRAFT
    or: 'অথবা', // DRAFT
    offlineBanner: 'অফলাইন — সংযোগ ফিরলে আবার চেষ্টা করো', // DOC (ADM states)
    showPassword: 'পাসওয়ার্ড দেখাও', // DRAFT
    hidePassword: 'পাসওয়ার্ড লুকাও', // DRAFT
    email: 'ইমেইল', // DRAFT
    password: 'পাসওয়ার্ড', // DRAFT
    signIn: 'সাইন ইন', // DRAFT
    signInAction: 'সাইন ইন করো', // DRAFT
    signOut: 'সাইন আউট', // DOC (AUTH-06)
    backToSignIn: 'সাইন ইনে ফিরে যাও', // DRAFT
    rateLimited: 'একটু পরে আবার চেষ্টা করো', // DOC (AUTH-03)
    skipToContent: 'মূল অংশে যাও', // DRAFT
    menu: 'মেনু', // DRAFT
    close: 'বন্ধ করো', // DRAFT
  },
  login: {
    title: 'সাইন ইন', // DRAFT
    valueLine: 'তোমার এইচএসসি প্রস্তুতির প্রশ্ন, অনুশীলন আর পরীক্ষা এক জায়গায়।', // DRAFT
    google: 'Google দিয়ে চালিয়ে যাও', // DOC
    submit: 'সাইন ইন করো', // DRAFT
    forgot: 'পাসওয়ার্ড ভুলে গেছ?', // DOC
    invalid: 'ইমেইল বা পাসওয়ার্ড মেলেনি', // DOC
    suspended: 'এই অ্যাকাউন্টটি এখন ব্যবহার করা যাচ্ছে না। সাহায্যের জন্য যোগাযোগ করো:', // DRAFT (+ support contact)
    accountNotLinked:
      'এই ইমেইলে আগেই পাসওয়ার্ড দিয়ে অ্যাকাউন্ট খোলা আছে। আগে পাসওয়ার্ড দিয়ে সাইন ইন করো।', // DRAFT (approved behaviour, copy not yet)
    resetRequired:
      'নিরাপত্তার জন্য তোমার পাসওয়ার্ড বদলাতে হবে। “পাসওয়ার্ড ভুলে গেছ?” থেকে নতুন পাসওয়ার্ড দাও।', // DRAFT
    offline: 'সাইন ইন করতে নেট লাগবে', // DOC
    genericError: 'সাইন ইন হয়নি। একটু পরে আবার চেষ্টা করো।', // DRAFT
  },
  forgot: {
    title: 'পাসওয়ার্ড ভুলে গেছ?', // DRAFT
    help: 'ইমেইলটা দাও, রিসেট লিংক পাঠিয়ে দেব।', // DRAFT
    submit: 'লিংক পাঠাও', // DOC
    success: 'ইমেইল থাকলে লিংক চলে যাবে', // DOC
  },
  reset: {
    title: 'নতুন পাসওয়ার্ড', // DRAFT
    newPassword: 'নতুন পাসওয়ার্ড', // DRAFT
    confirm: 'আবার লেখো', // DRAFT
    hint: 'কমপক্ষে ৮ অক্ষর। স্টাফ অ্যাকাউন্টের জন্য ১২ অক্ষর।', // DRAFT
    submit: 'নতুন পাসওয়ার্ড সেভ করো', // DOC
    mismatch: 'দুটি পাসওয়ার্ড মেলেনি', // DRAFT
    tooShort: 'পাসওয়ার্ড আরও বড় করো', // DRAFT
    tooShortStaff: 'স্টাফ অ্যাকাউন্টের পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে', // DRAFT
    expired: 'লিংকের মেয়াদ শেষ', // DOC
    requestAgain: 'নতুন লিংক চাও', // DRAFT
    success: 'পাসওয়ার্ড সেভ হয়েছে। এবার সাইন ইন করো।', // DRAFT
  },
  verify: {
    title: 'ইমেইল যাচাই', // DRAFT
    verifying: 'যাচাই হচ্ছে…', // DRAFT
    success: 'ইমেইল যাচাই হয়েছে', // DOC
    continue: 'চালিয়ে যাও', // DOC
    expired: 'এই লিংকের মেয়াদ শেষ, অথবা আগেই ব্যবহার করা হয়েছে।', // DRAFT
    resend: 'নতুন লিংক পাঠাও', // DRAFT
    resendLimit: 'ঘণ্টায় সর্বোচ্চ ৩ বার পাঠানো যায়।', // DRAFT (rule from PRD C.1)
    resent: 'নতুন লিংক পাঠানো হয়েছে', // DRAFT
  },
  devices: {
    title: 'ডিভাইস', // DRAFT
    help: 'যেসব ডিভাইসে তুমি সাইন ইন করা আছো।', // DRAFT
    thisDevice: 'এই ডিভাইস', // DOC
    activeNow: 'এখন সক্রিয়', // DOC
    signOut: 'সাইন আউট', // DOC
    onlyThis: 'শুধু এই ডিভাইসে সাইন ইন করা আছে', // DOC
    signInRequired: 'সাইন ইন করো', // DOC (AUTH-06 guest state)
    confirmTitle: 'সাইন আউট করো', // DOC (OV-06)
    confirmBody: 'এই ডিভাইসটি সাইন আউট হয়ে যাবে। আবার ব্যবহার করতে চাইলে নতুন করে সাইন ইন করতে হবে।', // DRAFT
    signedOut: 'ডিভাইসটি সাইন আউট হয়েছে', // DRAFT
    browserOs: '{browser} · {os}', // DOC format ("Chrome · Android")
  },
  admin: {
    title: 'অ্যাডমিন', // DRAFT
    welcome: 'স্বাগতম', // DRAFT
    yourRole: 'তোমার ভূমিকা', // DRAFT
    linksTitle: 'তুমি যা করতে পারো', // DRAFT
    noScreens: 'এখনো কোনো স্ক্রিন চালু হয়নি। শীঘ্রই আসছে।', // DRAFT
    newImport: 'নতুন ইমপোর্ট', // DOC (ADM-01 primary, Content Admin)
    account: 'অ্যাকাউন্ট', // DRAFT
    nav: {
      home: 'অ্যাডমিন হোম', // DOC
      academic: 'একাডেমিক কাঠামো', // DRAFT
      examBodies: 'পরীক্ষা বোর্ড', // DRAFT
      imports: 'ইমপোর্ট', // DRAFT
      questions: 'প্রশ্ন', // DRAFT
      devices: 'ডিভাইস', // DRAFT
    },
    roles: {
      STUDENT: 'শিক্ষার্থী', // DRAFT
      TEACHER: 'শিক্ষক', // DRAFT
      CONTENT_EDITOR: 'কনটেন্ট এডিটর', // DRAFT
      CONTENT_ADMIN: 'কনটেন্ট অ্যাডমিন', // DOC (SYS-03 example)
      ADMIN: 'অ্যাডমিন', // DRAFT
      SUPER_ADMIN: 'সুপার অ্যাডমিন', // DRAFT
    },
  },
  system: {
    notFound: { title: 'এই পাতাটা খুঁজে পাওয়া যায়নি' }, // DOC
    forbidden: {
      title: 'এই পাতাটা তোমার জন্য না', // DOC
      needsContentAdmin: 'এটা কনটেন্ট অ্যাডমিনের কাজ', // DOC
      needsAdmin: 'এটা অ্যাডমিনের কাজ', // DRAFT
      needsSuperAdmin: 'এটা সুপার অ্যাডমিনের কাজ', // DRAFT
      needsStaff: 'এটা শুধু কনটেন্ট টিমের জন্য', // DRAFT
    },
    error: { title: 'কিছু একটা ঠিকমতো হয়নি। আবার চেষ্টা করো।' }, // DOC
  },
} as const;
