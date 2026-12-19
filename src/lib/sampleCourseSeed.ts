import {
  createCourse,
  saveMeeting,
  saveProgram,
  saveProjectContext,
  saveTopic,
} from './firestoreStore';

export async function seedSampleCourseForUser(uid: string, trainerName: string) {
  const program = await saveProgram(uid, {
    id: '',
    title: 'Full Stack AI Engineering',
    description:
      'Production-focused track covering backend APIs, databases, frontend architecture, and LLM workflows.',
    targetAudience: 'Junior to Mid-Level Software Engineers',
  });

  const course = await createCourse(uid, {
    programId: program.id,
    title: 'Python Backend & FastAPI Practical Mastery',
    description:
      'Hands-on multi-session course taking developers from Python fundamentals to production FastAPI CRUD APIs and debugging.',
    subject: 'Python & FastAPI Backend Engineering',
    educationLevel: 'Intermediate Developers',
    technicalBackground: 'Basic programming literacy in any language',
    durationLabel: '3 Sessions (120 min each)',
    meetingCount: 3,
    moduleCount: 2,
    learningObjectives: [
      'Structure clean Python services using decorators and dependency injection',
      'Build, validate, and test production REST APIs with FastAPI and Pydantic',
      'Diagnose and resolve environment, import, and schema errors live',
    ],
    toolsAndLanguages: ['Python 3.12', 'FastAPI', 'Uvicorn', 'Pydantic', 'Swagger UI'],
    teachingApproach: 'Conversational theory followed by live step-by-step coding demonstrations',
    additionalInstructions: 'Keep speaking notes natural and include practical debugging checkpoints.',
    modules: [
      {
        id: 'mod_1',
        title: 'Module 1: Python Architecture Essentials',
        description: 'Core language patterns needed before building web services.',
        orderIndex: 0,
      },
      {
        id: 'mod_2',
        title: 'Module 2: FastAPI REST Service Build',
        description: 'Building and testing an end-to-end CRUD API live.',
        orderIndex: 1,
      },
    ],
    status: 'active',
  });

  const m1 = await saveMeeting(uid, course.id, {
    id: '',
    moduleTitle: 'Module 1: Python Architecture Essentials',
    orderIndex: 0,
    title: 'Meeting 1: Decorators, FastAPI Intro & CRUD Setup',
    objective: 'Understand how decorators work under the hood and bootstrap a live FastAPI CRUD service.',
    durationMinutes: 90,
    status: 'ready',
    isReady: true,
    recapFromPrevious: 'First session of the cohort — align on environment setup and architecture goals.',
    trainerNotes: 'Pause after Step 4 of the FastAPI lab to let students verify /docs in their browser.',
  });

  const m2 = await saveMeeting(uid, course.id, {
    id: '',
    moduleTitle: 'Module 2: FastAPI REST Service Build',
    orderIndex: 1,
    title: 'Meeting 2: Request Validation, Error Handling & Testing',
    objective: 'Harden endpoints with Pydantic models, status codes, and automated pytest checks.',
    durationMinutes: 90,
    status: 'draft',
    isReady: false,
    recapFromPrevious: 'Review the CRUD endpoints built in Meeting 1 and verify local Uvicorn server runs.',
    trainerNotes: '',
  });

  await saveMeeting(uid, course.id, {
    id: '',
    moduleTitle: 'Module 2: FastAPI REST Service Build',
    orderIndex: 2,
    title: 'Meeting 3: Dependency Injection & Project Wrap-Up',
    objective: 'Refactor database and service dependencies cleanly and run end-to-end verification.',
    durationMinutes: 90,
    status: 'draft',
    isReady: false,
    recapFromPrevious: 'Recap Pydantic validation and pytest suites from Meeting 2.',
    trainerNotes: '',
  });

  await saveTopic(uid, course.id, {
    id: '',
    meetingId: m1.id,
    orderIndex: 0,
    title: 'Python Decorators & Request Wrapping',
    durationMinutes: 25,
    topicType: 'theory',
    isEssential: true,
    isApproved: true,
    sections: {
      trainerIntroduction: {
        professionalIntro: `Welcome everyone! I'm ${trainerName || 'your lead trainer'}, and today we are connecting Python fundamentals directly to how modern web frameworks handle routes.`,
        experienceHook: 'Every production FastAPI or Flask app relies on decorators—understanding them removes all framework magic.',
        subjectIntro: 'We will unpack Python decorators in plain English before building our first FastAPI service.',
        learningObjectives: [
          'Explain functions as first-class objects',
          'Trace how @decorator wraps an endpoint handler',
        ],
      },
      topicIntroduction: {
        whatIsIt: 'A decorator is a callable that accepts a function and returns an enhanced function without altering the original source code.',
        whyRequired: 'Web frameworks use decorators like @app.get("/items") to register URL routes and attach cross-cutting behavior such as auth or timing.',
        problemSolved: 'Avoids repeating boilerplate logging, validation, or routing registration inside every business function.',
        whereUsed: 'FastAPI route handlers, pytest fixtures, caching (@lru_cache), and auth middleware.',
        prerequisites: ['Basic Python functions', 'Arguments (*args, **kwargs)'],
      },
      detailedTheory: {
        explanation:
          'In Python, functions are objects. You can pass a function into another function, define an inner wrapper function, and return that wrapper. The @ syntax is simply clean shorthand for func = decorator(func).',
        terminology: [
          { term: 'First-Class Function', definition: 'A function that can be assigned to variables and passed as arguments.' },
          { term: 'Closure', definition: 'An inner function that remembers variables from its enclosing scope.' },
        ],
        analogies: ['Think of a decorator like a gift box around a phone: the phone still works identically, but the box adds protection and a label.'],
        realWorldScenarios: ['Measuring endpoint execution latency across 40 API routes without duplicating timer code.'],
        conceptRelationships: 'Decorators rely on closures and directly enable FastAPI path operation registration.',
        advantages: ['Zero boilerplate duplication', 'Clean separation of concerns'],
        limitations: ['Stacking too many decorators can obscure stack traces unless functools.wraps is used'],
        misconceptions: ['Thinking @decorator runs only when the inner function is called—registration happens at import time!'],
        talkingPoints: ['Always mention functools.wraps so function metadata and OpenAPI docs stay intact.'],
      },
      conversationalNotes: {
        naturalIntro:
          "Okay, before we write our first FastAPI endpoint, let's demystify the `@app.get` line you see in every tutorial. It looks like magic, right? It's actually just Python passing a function into another function.",
        coreScript:
          "Imagine you wrote five API endpoints, and now your manager says, 'Log how long every endpoint takes.' You could copy-paste timing code into all five functions—or you wrap them once with a decorator.",
        realWorldAnalogyScript:
          "Picture a security badge scanner at an office door. The engineer inside still writes code the exact same way, but the scanner wraps entry with an identity check.",
        practicalExampleWalkthrough:
          "Look at this small timing wrapper: when Python sees `@log_timing` above `fetch_users`, it immediately hands `fetch_users` to `log_timing` and keeps the wrapped version ready.",
        pointsToEmphasize: [
          'Decorator registration executes once when the module loads.',
          'The inner wrapper executes on every HTTP request.',
        ],
        transitionToNext:
          "Now that `@app.get` makes total sense, let's open our terminal and build a live FastAPI CRUD service step by step.",
      },
      practicalExamples: [
        {
          title: 'Route Timing Decorator',
          scenario: 'Measure execution duration of any Python handler without modifying its core logic.',
          language: 'python',
          code: `import time\nfrom functools import wraps\n\ndef log_timing(fn):\n    @wraps(fn)\n    def wrapper(*args, **kwargs):\n        start = time.perf_counter()\n        result = fn(*args, **kwargs)\n        elapsed = (time.perf_counter() - start) * 1000\n        print(f"{fn.__name__} took {elapsed:.2f} ms")\n        return result\n    return wrapper\n\n@log_timing\ndef fetch_items():\n    return ["item-1", "item-2"]\n\nprint(fetch_items())`,
          expectedOutput: `fetch_items took 0.01 ms\n['item-1', 'item-2']`,
          stepByStepExplanation: '1. log_timing receives fetch_items. 2. wrapper measures time before and after calling fn. 3. @wraps preserves __name__.',
          commonMistakes: ['Forgetting return fn(*args, **kwargs) inside wrapper, which silently returns None.'],
          bestPractices: ['Always apply @wraps(fn) on production decorators.'],
        },
      ],
      visualExplanations: [
        {
          diagramType: 'sequence',
          title: 'How a FastAPI Decorator Registers & Handles a Request',
          caption: 'Import-time route registration vs request-time execution flow.',
          nodes: [
            { id: 'n1', label: 'Client HTTP GET', subtitle: '/items', layer: 0 },
            { id: 'n2', label: 'FastAPI Router', subtitle: 'Registered via @app.get', layer: 1 },
            { id: 'n3', label: 'Pydantic Validation', subtitle: 'Checks params & types', layer: 2 },
            { id: 'n4', label: 'Your Handler', subtitle: 'Returns JSON dict', layer: 3 },
          ],
          edges: [
            { from: 'n1', to: 'n2', label: 'Routes path' },
            { from: 'n2', to: 'n3', label: 'Validates input' },
            { from: 'n3', to: 'n4', label: 'Invokes fn()' },
          ],
        },
      ],
      studentInteraction: {
        questionsToAsk: ['What happens if we forget `return result` inside our wrapper function?'],
        knowledgeChecks: [
          {
            question: 'When does the outer decorator function execute?',
            expectedAnswer: 'At module import / definition time, whereas the inner wrapper runs on each call.',
          },
        ],
        exercises: ['Write a `@require_positive` decorator that validates the first numeric argument.'],
        shortAssignments: ['Refactor two repetitive print-logging functions into one decorator.'],
        discussionPoints: ['Why does OpenAPI documentation in FastAPI depend on function type hints?'],
      },
      summary: {
        importantConcepts: ['First-class functions', 'Closures', '@wraps metadata preservation'],
        keyTakeaways: ['Decorators separate cross-cutting plumbing from business logic.'],
        revisionQuestions: ['Why use *args and **kwargs inside a generic wrapper?'],
        nextTopicIntro: 'Next, we launch the Practical Lab Coach to scaffold and run our CRUD API with FastAPI.',
      },
    },
  });

  await saveTopic(uid, course.id, {
    id: '',
    meetingId: m1.id,
    orderIndex: 1,
    title: 'Build a Live CRUD API with FastAPI',
    durationMinutes: 50,
    topicType: 'practical',
    isEssential: true,
    isApproved: true,
    sections: {
      trainerIntroduction: {
        professionalIntro: 'Now we transition from concept to live engineering demonstration.',
        experienceHook: 'Interactive Swagger docs out of the box is one reason teams adopt FastAPI rapidly.',
        subjectIntro: 'We will create a virtual environment, install FastAPI, write CRUD endpoints, and verify live.',
        learningObjectives: ['Initialize a FastAPI app', 'Implement GET/POST endpoints', 'Verify via Swagger UI'],
      },
      topicIntroduction: {
        whatIsIt: 'Building a working REST API with automatic schema validation and OpenAPI docs.',
        whyRequired: 'Every backend developer needs to expose reliable, self-documented HTTP endpoints.',
        problemSolved: 'Eliminates manual JSON validation boilerplate and out-of-sync API docs.',
        whereUsed: 'Microservices, AI inference wrappers, internal tooling APIs.',
        prerequisites: ['Python 3.10+', 'Basic terminal usage'],
      },
      detailedTheory: {
        explanation: 'FastAPI pairs Starlette (async ASGI routing) with Pydantic (type-safe validation) to inspect Python type annotations at runtime.',
        terminology: [
          { term: 'ASGI', definition: 'Asynchronous Server Gateway Interface used by Uvicorn.' },
          { term: 'Pydantic BaseModel', definition: 'Declarative data validation class using type hints.' },
        ],
        analogies: ['Pydantic acts like a strict customs inspector at the API border before bad data enters your code.'],
        realWorldScenarios: ['Exposing an /items catalog service with automatic 422 errors on malformed payloads.'],
        conceptRelationships: 'Decorators bind URLs to handlers; Pydantic validates request bodies.',
        advantages: ['Fast development velocity', 'Automatic interactive /docs'],
        limitations: ['In-memory lists reset on server restart until wired to a database'],
        misconceptions: ['Running `python main.py` directly without `uvicorn` will not serve HTTP requests unless uvicorn.run is invoked.'],
        talkingPoints: ['Demonstrate a deliberate 422 validation error in Swagger so students see Pydantic in action.'],
      },
      conversationalNotes: {
        naturalIntro:
          "Alright, let's build this from an empty folder so you see every command and every file—no hidden boilerplate.",
        coreScript:
          "First we isolate our dependencies with a virtual environment. Why? Because global installs break other projects the moment versions drift.",
        realWorldAnalogyScript:
          "Think of a virtual environment like a clean workbench per project—each project gets its own exact set of tools.",
        practicalExampleWalkthrough:
          "Once Uvicorn boots on port 8000, we'll open /docs and test POST and GET live in Swagger.",
        pointsToEmphasize: ['Always verify the virtual environment is active before running pip install.'],
        transitionToNext: 'Next session we will persist these items and write automated pytest tests.',
      },
      practicalExamples: [],
      visualExplanations: [],
      studentInteraction: {
        questionsToAsk: ['What HTTP status code does FastAPI return if a required field is missing?'],
        knowledgeChecks: [
          {
            question: 'What command starts FastAPI with auto-reload during development?',
            expectedAnswer: 'uvicorn main:app --reload',
          },
        ],
        exercises: ['Add a DELETE /items/{item_id} endpoint returning 404 when missing.'],
        shortAssignments: ['Add a `price: float` field to ItemCreate with validation `gt=0`.'],
        discussionPoints: ['When should an endpoint return 201 Created vs 200 OK?'],
      },
      summary: {
        importantConcepts: ['Virtual environments', 'Uvicorn ASGI server', 'Pydantic models', 'Swagger /docs'],
        keyTakeaways: ['Type hints in FastAPI drive validation, serialization, and documentation simultaneously.'],
        revisionQuestions: ['Why does `uvicorn main:app` use `main` and `app`?'],
        nextTopicIntro: 'Next meeting we add validation constraints and automated tests.',
      },
    },
    practicalActivity: {
      title: 'Build & Verify a FastAPI CRUD API',
      objective: 'Scaffold a clean Python project, install FastAPI, implement CRUD routes, and test live via Swagger UI.',
      estimatedMinutes: 45,
      prerequisites: ['Python 3.10+ installed', 'Terminal access'],
      requiredTools: ['Python', 'pip', 'uvicorn', 'Browser'],
      environmentSetup: 'Create a dedicated workspace directory outside existing projects.',
      fileNamesAndLocations: ['fastapi-crud/main.py'],
      commandsToExecute: [
        'mkdir fastapi-crud && cd fastapi-crud',
        'python -m venv .venv && source .venv/bin/activate',
        'pip install fastapi uvicorn',
        'uvicorn main:app --reload',
      ],
      codeToWriteSummary: 'Define FastAPI instance, Pydantic Item schema, and GET/POST/DELETE endpoints in main.py.',
      expectedOutput: 'INFO: Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)',
      verificationInstructions: 'Open http://127.0.0.1:8000/docs and execute POST /items followed by GET /items.',
      commonErrors: [
        'ModuleNotFoundError: No module named fastapi (venv not activated)',
        'Error loading ASGI app. Attribute "app" not found in module "main" (wrong filename or variable name)',
      ],
      troubleshootingGuidance: 'Confirm `which python` points inside `.venv` and `main.py` defines `app = FastAPI()`.',
      finalExpectedResult: 'Working CRUD REST API serving interactive Swagger docs on port 8000.',
      steps: [
        {
          stepNumber: 1,
          stepTitle: 'Create project folder & virtual environment',
          goal: 'Isolate project dependencies cleanly.',
          trainerInstruction: 'Create the project folder and initialize a local Python virtual environment.',
          commandOrCode: 'mkdir fastapi-crud && cd fastapi-crud && python3 -m venv .venv',
          codeLanguage: 'bash',
          explanationForStudent: 'Explain why isolating packages prevents version conflicts across projects.',
          speakingNote: "First step: never install framework packages globally. Let's create a clean .venv sandbox.",
          expectedResult: 'A `.venv` directory is created inside `fastapi-crud`.',
          verificationInstruction: 'Run `ls -la` and confirm `.venv` exists.',
          nextStepHint: 'Activate the virtual environment before installing FastAPI.',
          alternativeApproach: 'On Windows PowerShell use `.venv\\Scripts\\Activate.ps1`, or `uv venv` if using uv.',
        },
        {
          stepNumber: 2,
          stepTitle: 'Activate venv & install FastAPI + Uvicorn',
          goal: 'Install the web framework and ASGI development server.',
          trainerInstruction: 'Activate `.venv` and install `fastapi` and `uvicorn`.',
          commandOrCode: 'source .venv/bin/activate && pip install fastapi uvicorn',
          codeLanguage: 'bash',
          explanationForStudent: 'Distinguish FastAPI (the framework) from Uvicorn (the ASGI server that listens on the port).',
          speakingNote: "Watch the terminal prompt change to `(.venv)`—that confirms our installs stay inside this project.",
          expectedResult: 'Successfully installed fastapi, pydantic, starlette, and uvicorn.',
          verificationInstruction: 'Run `python -c "import fastapi; print(fastapi.__version__)"`.',
          nextStepHint: 'Create `main.py` with our initial FastAPI app and CRUD routes.',
          alternativeApproach: 'Use `pip install "fastapi[standard]"` to include CLI tooling.',
        },
        {
          stepNumber: 3,
          stepTitle: 'Write FastAPI CRUD endpoints in main.py',
          goal: 'Implement Pydantic validation and GET/POST endpoints.',
          trainerInstruction: 'Create `main.py` and write the item model and route handlers.',
          commandOrCode: `from fastapi import FastAPI, HTTPException\nfrom pydantic import BaseModel\n\napp = FastAPI(title="Items API")\n\nclass ItemIn(BaseModel):\n    name: str\n    price: float\n\nitems_db: list[dict] = []\n\n@app.get("/items")\ndef list_items():\n    return {"items": items_db}\n\n@app.post("/items", status_code=201)\ndef create_item(item: ItemIn):\n    record = {"id": len(items_db) + 1, **item.model_dump()}\n    items_db.append(record)\n    return record`,
          codeLanguage: 'python',
          filePath: 'fastapi-crud/main.py',
          explanationForStudent: 'Highlight how `item: ItemIn` automatically parses JSON and validates types.',
          speakingNote: "Notice we didn't write a single `if isinstance(...)` check. Pydantic handles that from the type hints.",
          expectedResult: '`main.py` saved cleanly with zero syntax errors.',
          verificationInstruction: 'Confirm `main.py` exists in `fastapi-crud/` alongside `.venv`.',
          nextStepHint: 'Start Uvicorn with `--reload` and open Swagger UI.',
          alternativeApproach: 'Use an explicit `dict[int, dict]` store if you want O(1) lookup by ID.',
        },
        {
          stepNumber: 4,
          stepTitle: 'Run server & test through Swagger UI',
          goal: 'Boot the API server and verify live requests.',
          trainerInstruction: 'Launch Uvicorn and open `/docs` in your browser to execute POST and GET.',
          commandOrCode: 'uvicorn main:app --reload',
          codeLanguage: 'bash',
          explanationForStudent: 'Show how `main` refers to `main.py` and `app` refers to `app = FastAPI()`.',
          speakingNote: "Let's launch the server and test both a valid payload and an invalid price to see automatic 422 validation.",
          expectedResult: 'Uvicorn prints `Application startup complete.` on `http://127.0.0.1:8000`.',
          verificationInstruction: 'Open `http://127.0.0.1:8000/docs`, execute POST `/items`, and verify 201 Created response.',
          nextStepHint: 'Verify GET `/items` returns the created record.',
          alternativeApproach: 'Test via `curl -X POST http://127.0.0.1:8000/items -H "Content-Type: application/json" -d \'{"name":"Laptop","price":999}\'`.',
        },
      ],
    },
  });

  await saveTopic(uid, course.id, {
    id: '',
    meetingId: m2.id,
    orderIndex: 0,
    title: 'Pydantic Validation & Error Contracts',
    durationMinutes: 45,
    topicType: 'mixed',
    isEssential: true,
    isApproved: false,
  });

  await saveProjectContext(uid, course.id, {
    projectName: 'FastAPI Items Microservice',
    objectives: 'Build a clean, validated CRUD service step-by-step across the 3 cohort meetings.',
    architectureDecisions: ['Use Pydantic v2 BaseModel for request/response contracts', 'Separate route handlers from storage layer'],
    technologyChoices: ['Python 3.12', 'FastAPI', 'Uvicorn', 'Pydantic'],
    completedFeatures: ['Project scaffolding & virtual environment setup pattern'],
    pendingFeatures: ['In-memory CRUD endpoints', 'DELETE & error handling', 'Pytest integration tests'],
    importantSnippets: [],
    knownIssues: [],
    testingStatus: 'Manual Swagger testing scheduled in Meeting 1',
    deploymentStatus: 'Local development server',
  });

  return course.id;
}
