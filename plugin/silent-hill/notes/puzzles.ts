import type { Entry } from './shape.js';

/* Each puzzle by its place. The lines open on a tap: how to think of it first, then the answer. */
export const PUZZLES: readonly Entry[] = [
    {
        id: 'piano',
        title: 'The music room’s piano',
        summary: 'Five birds, and an order to press the keys.',
        from: 'step_silver',
        notes: [
            'A nudge: these birds have no voice, and five of the keys make no sound. White birds are white keys, black birds black ones. Later birds are placed by the ones before.',
            'The answer, counting only keys of one color from the left: second white, sixth white, last black, fifth white, first black.',
        ],
    },
    {
        id: 'valves',
        title: 'The valves in the boiler room',
        summary: 'Two wheels turn the bars at different speeds.',
        from: 'step_valves',
        notes: [
            'A nudge: every turn can be undone by turning the same wheel back, so nothing here can go wrong for good.',
            'The answer: turn the right wheel left, twice. Turn the left wheel right, once.',
        ],
    },
    {
        id: 'plates',
        title: 'The door with four plates',
        summary: 'The lines on the wall stand for colors.',
        from: 'step_plate_door',
        notes: [
            'A nudge: read each line as one color and go round the door clockwise, starting from the white square at the top. Three more squares are filled already.',
            'The answer: “Turtle” at the top right, “Hatter” at the bottom right, “Cat” at the bottom left, “Queen” at the top left.',
        ],
    },
    {
        id: 'store-lock',
        title: 'The padlock on Weaver Street',
        summary: 'Four numbers, from something dropped nearby.',
        from: 'step_store',
        notes: ['A nudge: choose Look for the receipt in your inventory.', 'The answer: 0473.'],
    },
    {
        id: 'motel-lock',
        title: 'The motel’s back door',
        summary: 'Four numbers, from a paper in a store.',
        from: 'step_motel',
        notes: ['A nudge: somebody at the store wrote it down beside a photograph of the motel.', 'The answer: 0886.'],
    },
    {
        id: 'names',
        title: 'The door with letters',
        summary: 'A list of the dead, and how to line them up.',
        from: 'step_names',
        notes: ['A nudge: put the five people in order of age, the youngest first, and look at how their names begin.', 'The answer: ALERT.'],
    },
    {
        id: 'signs',
        title: 'Signs and numbers',
        summary: 'Four signs have numbers. Three need one.',
        from: 'step_signs',
        notes: [
            'A nudge: count the arms and legs in each picture. The fish have none.',
            'The answer, from left to right on the pillar: 6, 4, 8.',
        ],
    },
    {
        id: 'paintings',
        title: 'Paintings and buttons',
        summary: 'Two doors, with three sets of buttons apiece.',
        from: 'step_altar',
        notes: [
            'A nudge: stand before each painting and use the Camera from your inventory. The flash brings out three shapes.',
            'The answer: draw the left painting’s three shapes on the left door’s buttons, in the same order, and the right painting’s on the right door’s.',
        ],
    },
];
