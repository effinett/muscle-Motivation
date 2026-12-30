/* Muscle Gain, 90-Day Fat Loss Blueprint and Glute Builder at 30, 45, 60 and 90 minutes, written out.
 * PROPOSAL, not applied. These Programs' stored plans were written for a timer that counted one side of one-sided
 * work and 45 seconds for every set, so 108 of their 144 versions really run past the length chosen. Each version
 * below is the closest workout to today's that truly fits.
 *
 *   node benchmarks/gym-length-versions.js   writes the pending migration, its recovery and docs/pre-workout-sheet/gym-lengths.md
 *
 * Rules used to write them:
 *   • a version that already fits stays exactly as it is today;
 *   • main lifts keep today's sets. The one exception is Fat Loss Full Body B at 30 minutes, at its approved floors;
 *   • rep ranges, rest and exercise order never change, and no exercise is new to its workout;
 *   • compound lifts outlast isolation work, and the workout as written outlasts what a longer plan adds;
 *   • Fat Loss keeps its walk at 60 (8 minutes or more) and 90, never at 30 or 45. Glute Builder walks only at 90. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const W = require('../workout-duration.js');
const PV = require('../program-variants.js');
const { PROGRAMS } = require('./program-sessions.js');
const { META } = require('./muscle-gain-programming-review.js');
const { EXERCISE_CATALOG } = require('./exercise-fixtures.js');

// 'Name sets' in order. The walk's sets are always 1; its minutes are whatever time is left. A string names the same workout.
const VERSIONS = {
  muscle_gain: {
    full_a: {
      30: 'Barbell Back Squat 3, Bench Press 3, Barbell Row 3',
      45: 'Barbell Back Squat 4, Bench Press 4, Barbell Row 4, Romanian Deadlift 2',
      60: 'Barbell Back Squat 4, Bench Press 4, Barbell Row 4, Romanian Deadlift 3, Bicep Curl 3, Tricep Pushdown 3',
      90: 'Barbell Back Squat 4, Bench Press 4, Barbell Row 4, Romanian Deadlift 4, Bicep Curl 3, Tricep Pushdown 3, Plank 3, Lat Pulldown 3, Lateral Raise 3, Standing Calf Raise 3',
    },
    full_b: {
      30: 'Bulgarian Split Squat 2, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 2',
      45: 'Bulgarian Split Squat 3, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 3, Dead Bug 3',
      60: 'Bulgarian Split Squat 3, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 3, Lateral Raise 3, Dead Bug 3, Barbell Row 3',
      90: 'Bulgarian Split Squat 3, Overhead Press 3, Lat Pulldown 3, Romanian Deadlift 4, Lateral Raise 4, Dead Bug 3, Barbell Row 3, Incline Dumbbell Press 3, Hammer Curl 3, Overhead Tricep Extension 3, Standing Calf Raise 3',
    },
    full_c: {
      30: 'Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3, Leg Curl 2',
      45: 'Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3, Face Pull 3, Leg Curl 3, Farmer Carry 3',
      60: 'Leg Press 3, Incline Dumbbell Press 3, Seated Cable Row 3, Face Pull 3, Leg Curl 3, Farmer Carry 3, Romanian Deadlift 3, Lat Pulldown 3',
      90: 'Leg Press 4, Incline Dumbbell Press 3, Seated Cable Row 3, Face Pull 3, Leg Curl 3, Farmer Carry 3, Romanian Deadlift 3, Lat Pulldown 3, Bicep Curl 3, Tricep Pushdown 3, Lateral Raise 3',
    },
    upper_a: {
      30: 'Bench Press 3, Barbell Row 3, Dumbbell Shoulder Press 2, Lat Pulldown 2',
      45: 'Bench Press 4, Barbell Row 4, Dumbbell Shoulder Press 2, Lat Pulldown 2, Tricep Pushdown 2',
      60: 'Bench Press 4, Barbell Row 4, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 2, Tricep Pushdown 3',
      90: 'Bench Press 5, Barbell Row 5, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3, Incline Dumbbell Press 3, Lateral Raise 3',
    },
    lower_a: {
      30: 'Barbell Back Squat 3, Romanian Deadlift 3, Dead Bug 2',
      45: 'Barbell Back Squat 4, Romanian Deadlift 4, Reverse Lunge 2, Standing Calf Raise 2, Dead Bug 2',
      60: 'Barbell Back Squat 4, Romanian Deadlift 4, Reverse Lunge 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3',
      90: 'Barbell Back Squat 5, Romanian Deadlift 4, Reverse Lunge 3, Leg Curl 3, Leg Extension 3, Standing Calf Raise 3, Dead Bug 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3',
    },
    upper_b: {
      30: 'Incline Dumbbell Press 3, Seated Cable Row 4, Lat Pulldown 2, Overhead Tricep Extension 2',
      45: 'Incline Dumbbell Press 4, Seated Cable Row 4, Lat Pulldown 3, Lateral Raise 2, Hammer Curl 2, Overhead Tricep Extension 2',
      60: 'Incline Dumbbell Press 4, Seated Cable Row 4, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3',
      90: 'Incline Dumbbell Press 5, Seated Cable Row 4, Lat Pulldown 4, Lateral Raise 4, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3, Cable Fly 3, Face Pull 3, Straight-Arm Pulldown 2',
    },
    lower_b: {
      30: 'Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 2, Hip Thrust 2',
      45: 'Leg Press 4, Romanian Deadlift 3, Bulgarian Split Squat 2, Hip Thrust 3, Leg Curl 2, Seated Calf Raise 2',
      60: 'Leg Press 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 3, Seated Calf Raise 3, Hanging Knee Raise 3',
      90: 'Leg Press 5, Romanian Deadlift 4, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 3, Seated Calf Raise 4, Hanging Knee Raise 3, Leg Extension 3, Standing Calf Raise 2, Dead Bug 3',
    },
    push_a: {
      30: 'Bench Press 3, Overhead Press 3, Lateral Raise 2, Tricep Pushdown 2',
      45: 'Bench Press 4, Overhead Press 3, Lateral Raise 3, Cable Fly 2, Tricep Pushdown 2, Overhead Tricep Extension 2',
      60: 'Bench Press 4, Overhead Press 3, Lateral Raise 3, Cable Fly 3, Tricep Pushdown 3, Overhead Tricep Extension 2, Plank 3',
      90: 'Bench Press 5, Overhead Press 3, Lateral Raise 4, Cable Fly 3, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 3, Incline Dumbbell Press 3, Dumbbell Shoulder Press 2, Incline Treadmill Walk 1',
    },
    pull_a: {
      30: 'Lat Pulldown 4, Barbell Row 3, Face Pull 2',
      45: 'Lat Pulldown 4, Barbell Row 4, Face Pull 3, Straight-Arm Pulldown 2, Barbell Curl 2, Hammer Curl 2',
      60: 'Lat Pulldown 4, Barbell Row 4, Face Pull 3, Straight-Arm Pulldown 3, Barbell Curl 3, Hammer Curl 2, Hanging Knee Raise 3',
      90: 'Lat Pulldown 4, Barbell Row 5, Face Pull 4, Straight-Arm Pulldown 3, Barbell Curl 3, Hammer Curl 3, Hanging Knee Raise 3, Seated Cable Row 3, Bicep Curl 2, Incline Treadmill Walk 1',
    },
    legs_a: {
      30: 'Barbell Back Squat 3, Romanian Deadlift 2, Leg Curl 2, Dead Bug 2',
      45: 'Barbell Back Squat 4, Romanian Deadlift 3, Bulgarian Split Squat 2, Standing Calf Raise 2, Dead Bug 3',
      60: 'Barbell Back Squat 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Leg Curl 2, Leg Extension 2, Standing Calf Raise 3, Dead Bug 3',
      90: 'Barbell Back Squat 5, Romanian Deadlift 4, Bulgarian Split Squat 3, Leg Curl 3, Leg Extension 3, Standing Calf Raise 3, Dead Bug 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3',
    },
    push_b: {
      30: 'Incline Bench Press 4, Machine Shoulder Press 3, Rope Pushdown 2',
      45: 'Incline Bench Press 4, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 2, Rope Pushdown 2, Overhead Cable Triceps Extension 2',
      60: 'Incline Bench Press 5, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 3, Rope Pushdown 2, Overhead Cable Triceps Extension 2, Cable Crunch 3',
      90: 'Incline Bench Press 5, Machine Shoulder Press 3, Pec Deck 4, Cable Lateral Raise 4, Rope Pushdown 3, Overhead Cable Triceps Extension 3, Cable Crunch 3, Close-Grip Bench Press 3, Incline Treadmill Walk 1',
    },
    pull_b: {
      30: 'Neutral-Grip Lat Pulldown 4, Chest-Supported Row 3, Reverse Pec Deck 2',
      45: 'Neutral-Grip Lat Pulldown 4, Chest-Supported Row 4, Single-Arm Cable Row 2, Reverse Pec Deck 3, Incline Dumbbell Curl 3',
      60: 'Neutral-Grip Lat Pulldown 4, Chest-Supported Row 4, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Cable Curl 2, Hanging Leg Raise 3',
      90: 'Neutral-Grip Lat Pulldown 4, Chest-Supported Row 5, Single-Arm Cable Row 3, Reverse Pec Deck 4, Incline Dumbbell Curl 3, Cable Curl 3, Hanging Leg Raise 3, Dumbbell Row 3, Incline Treadmill Walk 1',
    },
    legs_b: {
      30: 'Hack Squat 3, Hip Thrust 4, Walking Lunge 2',
      45: 'Hack Squat 4, Hip Thrust 4, Walking Lunge 3, Seated Leg Curl 2, Leg Extension 2',
      60: 'Hack Squat 4, Hip Thrust 4, Walking Lunge 3, Seated Leg Curl 3, Leg Extension 2, Seated Calf Raise 2, Hanging Knee Raise 3',
      90: 'Hack Squat 5, Hip Thrust 5, Walking Lunge 3, Seated Leg Curl 4, Leg Extension 3, Seated Calf Raise 4, Hanging Knee Raise 3, Leg Press 3, Dead Bug 3',
    },
  },
  fat_loss_blueprint: {
    full_a: {
      30: 'Goblet Squat 2, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 2',
      45: 'Goblet Squat 3, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 4, Bicep Curl 2, Plank 3',
      60: 'Goblet Squat 3, Dumbbell Press 3, Seated Cable Row 3, Romanian Deadlift 3, Bicep Curl 2, Plank 3, Incline Treadmill Walk 1',
      90: 'Goblet Squat 4, Dumbbell Press 3, Seated Cable Row 4, Romanian Deadlift 4, Bicep Curl 2, Plank 3, Lat Pulldown 3, Lateral Raise 3, Incline Treadmill Walk 1',
    },
    full_b: {
      30: 'Split Squat 2, Lat Pulldown 3, Dumbbell Shoulder Press 3, Dead Bug 2',
      45: 'Split Squat 3, Incline Dumbbell Press 2, Lat Pulldown 3, Hip Thrust 2, Dumbbell Shoulder Press 3, Dead Bug 3',
      60: 'Split Squat 3, Incline Dumbbell Press 3, Lat Pulldown 3, Hip Thrust 3, Dumbbell Shoulder Press 3, Dead Bug 3, Incline Treadmill Walk 1',
      90: 'Split Squat 3, Incline Dumbbell Press 4, Lat Pulldown 4, Hip Thrust 3, Dumbbell Shoulder Press 3, Dead Bug 3, Seated Cable Row 2, Bicep Curl 2, Incline Treadmill Walk 1',
    },
    full_c: {
      30: 'Leg Press 3, Dumbbell Shoulder Press 3, Dumbbell Row 3',
      45: 'Leg Press 4, Dumbbell Shoulder Press 4, Dumbbell Row 3, Leg Curl 3, Farmer Carry 3',
      60: 'Leg Press 3, Dumbbell Shoulder Press 3, Dumbbell Row 3, Leg Curl 3, Lateral Raise 2, Farmer Carry 3, Incline Treadmill Walk 1',
      90: 'Leg Press 4, Dumbbell Shoulder Press 3, Dumbbell Row 3, Leg Curl 3, Lateral Raise 2, Farmer Carry 3, Incline Dumbbell Press 3, Lat Pulldown 3, Incline Treadmill Walk 1',
    },
    upper_a: {
      30: 'Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Lat Pulldown 2',
      45: 'Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3',
      60: 'Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3, Plank 2, Incline Treadmill Walk 1',
      90: 'Dumbbell Press 4, Seated Cable Row 4, Dumbbell Shoulder Press 4, Lat Pulldown 3, Tricep Pushdown 3, Bicep Curl 3, Plank 3, Lateral Raise 2, Incline Treadmill Walk 1',
    },
    lower_a: {
      30: 'Goblet Squat 3, Romanian Deadlift 3, Split Squat 2, Dead Bug 2',
      45: 'Goblet Squat 4, Romanian Deadlift 3, Split Squat 3, Standing Calf Raise 3, Dead Bug 3',
      60: 'Goblet Squat 3, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3, Incline Treadmill Walk 1',
      90: 'Goblet Squat 4, Romanian Deadlift 4, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3, Hip Thrust 2, Farmer Carry 2, Incline Treadmill Walk 1',
    },
    upper_b: {
      30: 'Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 2',
      45: 'Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3',
      60: 'Incline Dumbbell Press 3, Seated Cable Row 3, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 2, Incline Treadmill Walk 1',
      90: 'Incline Dumbbell Press 4, Seated Cable Row 4, Lat Pulldown 3, Lateral Raise 3, Hammer Curl 3, Overhead Tricep Extension 3, Plank 3, Face Pull 3, Incline Treadmill Walk 1',
    },
    lower_b: {
      30: 'Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 2, Hip Thrust 2',
      45: 'Leg Press 4, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Seated Calf Raise 2, Hanging Knee Raise 2',
      60: 'Leg Press 3, Romanian Deadlift 3, Bulgarian Split Squat 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3, Incline Treadmill Walk 1',
      90: 'Leg Press 4, Romanian Deadlift 4, Bulgarian Split Squat 3, Hip Thrust 3, Seated Calf Raise 3, Hanging Knee Raise 3, Leg Curl 2, Dead Bug 2, Incline Treadmill Walk 1',
    },
    push_a: {
      30: 'Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 2, Lateral Raise 2',
      45: 'Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 3',
      60: 'Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 2, Incline Treadmill Walk 1',
      90: 'Dumbbell Press 4, Dumbbell Shoulder Press 4, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Overhead Tricep Extension 3, Plank 3, Face Pull 3, Incline Treadmill Walk 1',
    },
    pull_a: {
      30: 'Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 2, Face Pull 2',
      45: 'Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 2',
      60: 'Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 2, Hanging Knee Raise 2, Incline Treadmill Walk 1',
      90: 'Lat Pulldown 4, Seated Cable Row 4, Dumbbell Row 3, Face Pull 3, Bicep Curl 3, Hammer Curl 2, Hanging Knee Raise 3, Farmer Carry 3, Incline Treadmill Walk 1',
    },
    legs_a: {
      30: 'Goblet Squat 3, Romanian Deadlift 3, Split Squat 2, Dead Bug 2',
      45: 'Goblet Squat 4, Romanian Deadlift 3, Split Squat 3, Standing Calf Raise 3, Dead Bug 3',
      60: 'Goblet Squat 3, Romanian Deadlift 3, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3, Incline Treadmill Walk 1',
      90: 'Goblet Squat 4, Romanian Deadlift 4, Split Squat 3, Leg Curl 3, Standing Calf Raise 3, Dead Bug 3, Hip Thrust 2, Farmer Carry 2, Incline Treadmill Walk 1',
    },
    push_b: {
      30: 'Incline Dumbbell Press 3, Machine Shoulder Press 3, Pec Deck 2, Rope Pushdown 2',
      45: 'Incline Dumbbell Press 4, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 2, Rope Pushdown 2, Cable Crunch 3',
      60: 'Incline Dumbbell Press 3, Machine Shoulder Press 3, Pec Deck 3, Cable Lateral Raise 3, Rope Pushdown 3, Cable Crunch 3, Incline Treadmill Walk 1',
      90: 'Incline Dumbbell Press 4, Machine Shoulder Press 4, Pec Deck 4, Cable Lateral Raise 3, Rope Pushdown 3, Cable Crunch 3, Face Pull 3, Incline Treadmill Walk 1',
    },
    pull_b: {
      30: 'Neutral-Grip Lat Pulldown 3, Chest-Supported Row 3, Reverse Pec Deck 2, Dead Bug 2',
      45: 'Neutral-Grip Lat Pulldown 4, Chest-Supported Row 3, Single-Arm Cable Row 2, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Dead Bug 2',
      60: 'Neutral-Grip Lat Pulldown 3, Chest-Supported Row 3, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Dead Bug 3, Incline Treadmill Walk 1',
      90: 'Neutral-Grip Lat Pulldown 4, Chest-Supported Row 4, Single-Arm Cable Row 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Dead Bug 3, Hammer Curl 2, Face Pull 2, Incline Treadmill Walk 1',
    },
    legs_b: {
      30: 'Leg Press 3, Hip Thrust 3, Walking Lunge 2, Seated Leg Curl 2',
      45: 'Leg Press 4, Hip Thrust 3, Walking Lunge 3, Seated Leg Curl 2, Seated Calf Raise 2, Plank 3',
      60: 'Leg Press 3, Hip Thrust 3, Walking Lunge 3, Seated Leg Curl 3, Seated Calf Raise 3, Plank 3, Incline Treadmill Walk 1',
      90: 'Leg Press 4, Hip Thrust 4, Walking Lunge 3, Seated Leg Curl 3, Seated Calf Raise 3, Plank 3, Leg Extension 2, Farmer Carry 3, Incline Treadmill Walk 1',
    },
  },
  glute_builder: {
    glute_a: {
      30: 'Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 2',
      45: 'Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 3, Seated Hip Abduction 2, Dead Bug 3',
      60: 'Hip Thrust 4, Romanian Deadlift 3, Reverse Lunge 3, Leg Curl 2, Cable Kickback 3, Seated Hip Abduction 2, Dead Bug 3',
      90: 'Hip Thrust 5, Romanian Deadlift 3, Reverse Lunge 3, Leg Curl 4, Cable Kickback 3, Seated Hip Abduction 3, Dead Bug 3, Leg Extension 3, Standing Calf Raise 3, Cable Crunch 3, Incline Treadmill Walk 1',
    },
    full_body_glute: {
      30: 'Goblet Squat 2, Single-Leg Hip Thrust 2, Incline Dumbbell Press 3, Seated Cable Row 2',
      45: 'Goblet Squat 3, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 2, Seated Cable Row 3, Dumbbell Shoulder Press 2',
      60: 'Goblet Squat 4, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Plank 3',
      90: 'Goblet Squat 4, Single-Leg Hip Thrust 3, Incline Dumbbell Press 3, Lat Pulldown 3, Seated Cable Row 3, Dumbbell Shoulder Press 3, Plank 3, Lateral Raise 3, Face Pull 3, Bicep Curl 2, Tricep Pushdown 2, Standing Calf Raise 3, Incline Treadmill Walk 1',
    },
    glute_b: {
      30: 'Romanian Deadlift 4, Leg Press 3, Hip Thrust 3',
      45: 'Romanian Deadlift 4, Leg Press 3, Bulgarian Split Squat 3, Hip Thrust 3, Plank 2',
      60: 'Romanian Deadlift 4, Leg Press 4, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 2, Standing Hip Abduction 2, Plank 3',
      90: 'Romanian Deadlift 4, Leg Press 4, Bulgarian Split Squat 3, Hip Thrust 3, Leg Curl 4, Standing Hip Abduction 3, Plank 3, Leg Extension 3, Seated Calf Raise 3, Cable Crunch 3, Incline Treadmill Walk 1',
    },
    glute_lower_a: 'glute_a',
    upper_a: {
      30: 'Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Plank 2',
      45: 'Dumbbell Press 3, Seated Cable Row 3, Dumbbell Shoulder Press 2, Lat Pulldown 3, Bicep Curl 2, Tricep Pushdown 2, Plank 3',
      60: 'Dumbbell Press 4, Seated Cable Row 3, Dumbbell Shoulder Press 3, Lat Pulldown 3, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3',
      90: 'Dumbbell Press 4, Seated Cable Row 4, Dumbbell Shoulder Press 4, Lat Pulldown 4, Face Pull 3, Bicep Curl 3, Tricep Pushdown 3, Plank 3, Lateral Raise 3, Hammer Curl 2, Incline Treadmill Walk 1',
    },
    glute_lower_b: 'glute_b',
    upper_b: {
      30: 'Incline Dumbbell Press 3, Neutral-Grip Lat Pulldown 3, Chest-Supported Dumbbell Row 2, Dead Bug 2',
      45: 'Incline Dumbbell Press 3, Neutral-Grip Lat Pulldown 3, Chest-Supported Dumbbell Row 3, Lateral Raise 3, Overhead Tricep Extension 2, Dead Bug 3',
      60: 'Incline Dumbbell Press 4, Neutral-Grip Lat Pulldown 4, Chest-Supported Dumbbell Row 3, Lateral Raise 3, Hammer Curl 2, Overhead Tricep Extension 2, Dead Bug 3, Face Pull 2',
      90: 'Incline Dumbbell Press 4, Neutral-Grip Lat Pulldown 4, Chest-Supported Dumbbell Row 4, Lateral Raise 4, Hammer Curl 4, Overhead Tricep Extension 4, Dead Bug 3, Face Pull 3, Tricep Pushdown 2, Seated Cable Row 3, Incline Treadmill Walk 1',
    },
    upper_push_a: {
      30: 'Dumbbell Press 3, Dumbbell Shoulder Press 3, Lateral Raise 2, Plank 2',
      45: 'Dumbbell Press 3, Dumbbell Shoulder Press 3, Incline Dumbbell Press 3, Lateral Raise 3, Tricep Pushdown 3, Plank 3',
      60: 'Dumbbell Press 4, Dumbbell Shoulder Press 4, Incline Dumbbell Press 3, Lateral Raise 4, Tricep Pushdown 3, Plank 3, Face Pull 3',
      90: 'Dumbbell Press 4, Dumbbell Shoulder Press 4, Incline Dumbbell Press 4, Lateral Raise 4, Tricep Pushdown 4, Overhead Tricep Extension 3, Plank 3, Face Pull 3, Triceps Kickback 3, Cable Lateral Raise 3, Incline Treadmill Walk 1',
    },
    upper_pull_a: {
      30: 'Lat Pulldown 3, Seated Cable Row 3, Face Pull 2, Dead Bug 2',
      45: 'Lat Pulldown 3, Seated Cable Row 3, Dumbbell Row 2, Face Pull 3, Bicep Curl 2, Dead Bug 3',
      60: 'Lat Pulldown 4, Seated Cable Row 4, Dumbbell Row 2, Face Pull 3, Bicep Curl 3, Hammer Curl 2, Dead Bug 3, Reverse Pec Deck 2',
      90: 'Lat Pulldown 4, Seated Cable Row 4, Dumbbell Row 3, Face Pull 4, Bicep Curl 4, Hammer Curl 3, Dead Bug 3, Reverse Pec Deck 3, Incline Dumbbell Curl 3, Incline Treadmill Walk 1',
    },
    glute_pump: {
      30: 'Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 2, Seated Hip Abduction 2',
      45: 'Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 2, Seated Hip Abduction 2, Leg Curl 2',
      60: 'Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 2, Seated Hip Abduction 3, Leg Curl 2, Standing Calf Raise 2, Dead Bug 3',
      90: 'Hip Thrust 3, Walking Lunge 3, Cable Pull-Through 3, Cable Kickback 3, Seated Hip Abduction 3, Leg Curl 4, Leg Extension 3, Standing Calf Raise 3, Dead Bug 3, Incline Treadmill Walk 1',
    },
  },
};

const byId = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
const catalog = (id) => byId.get(id);
const root = path.join(__dirname, '..');
const sb = {}; vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(root, 'schedules.js'), 'utf8') + ';this.S = PROGRAM_SCHEDULES;', sb);
const DAYS = Object.fromEntries(Object.keys(VERSIONS).map((slug) => [slug, sb.S[slug]]));
const SESSION_KEYS = Object.fromEntries(Object.keys(VERSIONS).map((slug) => [slug, Object.keys(VERSIONS[slug])]));
// Stored rows that are older names of the same workout.
const OLD_NAMES = { muscle_gain: { push: 'push_a', pull: 'pull_a', legs: 'legs_a' }, fat_loss_blueprint: { push: 'push_a', pull: 'pull_a', legs: 'legs_a' }, glute_builder: {} };

function versionsFor(slug, key) {
  const v = VERSIONS[slug][key], text = typeof v === 'string' ? VERSIONS[slug][v] : v;
  const s = PROGRAMS[slug].sessions[key], rows = s.exercises.concat(s.plan.add.map((a) => a.exercise).filter(Boolean));
  return Object.fromEntries(Object.entries(text).map(([min, list]) => [min, list.split(', ').map((x) => {
    const m = /^(.+) (\d+)$/.exec(x), row = rows.find((e) => e.name === m[1]);
    if (!row) throw new Error(slug + '/' + key + ' @' + min + ': ' + m[1] + ' is not in this workout or its plan');
    return [row.exercise_id, Number(m[2])];
  })]));
}
const planFor = (slug, key) => Object.assign({}, PROGRAMS[slug].sessions[key].plan, { versions: versionsFor(slug, key) });
const BUILD = {
  today: (slug, key, min) => W.build(PROGRAMS[slug].sessions[key].exercises, PROGRAMS[slug].sessions[key].plan, min),
  without: (slug, key, min) => W.build(PROGRAMS[slug].sessions[key].exercises, PROGRAMS[slug].sessions[key].plan, min, { strict: true, catalog }),
  proposed: (slug, key, min) => W.build(PROGRAMS[slug].sessions[key].exercises, planFor(slug, key), min, { strict: true, catalog }),
};
const seconds = (exercises, min) => W.estimate(exercises.map((e) => W.withCatalog(e, catalog(e.exercise_id))), min, 'detailed');
const week = (slug, days, min, version) => PV.evaluateWeek(DAYS[slug][days].map((k) => ({ exercises: BUILD[version](slug, k, min).exercises })), META);
const each = (fn) => { for (const slug of Object.keys(VERSIONS)) for (const key of SESSION_KEYS[slug]) for (const min of W.LENGTHS) fn(slug, key, min, PROGRAMS[slug].sessions[key].plan); };
const setsOf = (r, id) => (r.exercises.find((e) => e.exercise_id === id) || { sets: 0 }).sets;
const lifting = (r) => r.exercises.filter((e) => !e.optional).reduce((n, e) => n + e.sets, 0);

function overruns(version) {
  const out = { of: 0, over: 0, max: 0, at: '', by: [0, 0, 0, 0] };
  each((slug, key, min) => {
    const over = seconds(BUILD[version](slug, key, min).exercises, min) - min * 60;
    out.of++;
    if (over > 0) { out.over++; out.by[W.LENGTHS.indexOf(min)]++; }
    if (over > out.max) { out.max = over; out.at = slug + '/' + key + ' @' + min; }
  });
  return out;
}
function mainLosses(version) {
  const out = [];
  each((slug, key, min, plan) => { const a = BUILD.today(slug, key, min), b = BUILD[version](slug, key, min);
    plan.essential.forEach((id) => { if (setsOf(b, id) < setsOf(a, id)) out.push([slug, key, min, byId.get(id).name, setsOf(a, id), setsOf(b, id)]); }); });
  return out;
}

const NAMES = { muscle_gain: 'Muscle Gain', fat_loss_blueprint: '90-Day Fat Loss Blueprint', glute_builder: 'Glute Builder' };
const clock = (sec) => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
const say = (r) => r.exercises.map((e) => (e.optional ? 'walk ' + Math.round(e.reps_high / 60) + ' min' : e.name + ' ' + e.sets)).join(', ');
const same = (a, b) => JSON.stringify(a.exercises.map((e) => [e.exercise_id, e.sets, e.reps_high])) === JSON.stringify(b.exercises.map((e) => [e.exercise_id, e.sets, e.reps_high]));

function report() {
  const now = overruns('today'), plain = overruns('without'), next = overruns('proposed'), lossPlain = mainLosses('without'), lossNext = mainLosses('proposed');
  const row = (name, o, l) => '| ' + [name, o.over + ' of ' + o.of, o.by.join(' / '), o.max ? clock(o.max) : 'none', l].join(' | ') + ' |';
  const out = ['# Gym Programs: lengths that really fit', '',
    'Generated by `node benchmarks/gym-length-versions.js`. Do not edit by hand. **Proposal, not applied.** Stored by',
    '`supabase/pending/training_2_gym_length_versions.sql`. Replaces the earlier five-workout Muscle Gain proposal.', '',
    '## Result', '', 'Timed with the rep range, both sides of one-sided work, full rest, changeovers, warm-up and the optional walk.', '',
    '| | Past the chosen length | By 30 / 45 / 60 / 90 | Longest overrun | Main lifts below today\'s sets |', '|---|---|---|---|---|',
    row('Live today', now, 'n/a'), row('New timer, stored plans unchanged', plain, lossPlain.length), row('New timer with this proposal', next, lossNext.length), '',
    'The only main lifts below today\'s sets with this proposal: ' + lossNext.map((l) => l[3] + ' ' + l[4] + ' to ' + l[5]).join(' and ') + ', both in Fat Loss Full Body B at 30 minutes. Both stay at the',
    'floors approved for that workout.', ''];
  const zero = [];
  for (const slug of Object.keys(VERSIONS)) {
    out.push('## ' + NAMES[slug], '', '### Workouts that change', '', 'Numbers are working sets. Workouts not listed stay exactly as they are.', '', '| Workout | Min | Today | Proposed |', '|---|---|---|---|');
    for (const key of SESSION_KEYS[slug]) {
      if (typeof VERSIONS[slug][key] === 'string') { out.push('| ' + key + ' | all | Same workout as ' + VERSIONS[slug][key] + ' | |'); continue; }
      for (const min of W.LENGTHS) {
        const a = BUILD.today(slug, key, min), b = BUILD.proposed(slug, key, min);
        if (!same(a, b)) out.push('| ' + [key, min, '**' + clock(seconds(a.exercises, min)) + '** ' + say(a), '**' + clock(b.estimateSec) + '** ' + say(b)].join(' | ') + ' |');
      }
    }
    out.push('', '### Weekly volume', '', 'Today / proposed, when every workout that week is the same length. Direct sets plus half of indirect sets: a guide for comparing, not measured stimulus.', '');
    for (const min of W.LENGTHS) {
      out.push('**' + min + ' minutes**', '', '| Muscle | ' + [2, 3, 4, 5, 6].map((d) => d + ' days').join(' | ') + ' |', '|---|---|---|---|---|---|');
      const w = [2, 3, 4, 5, 6].map((d) => [week(slug, d, min, 'today'), week(slug, d, min, 'proposed')]);
      PV.GROUPS.forEach((g) => out.push('| ' + g + ' | ' + w.map(([a, b]) => a.muscles[g].effective === b.muscles[g].effective ? String(a.muscles[g].effective) : a.muscles[g].effective + ' / ' + b.muscles[g].effective).join(' | ') + ' |'));
      out.push('');
      w.forEach(([a, b], i) => ['Core', 'Calves'].forEach((g) => { if (!b.muscles[g].direct) zero.push([NAMES[slug], min, i + 2, g, a.muscles[g].direct]); }));
    }
  }
  out.push('## Weeks with no direct core or calf work', '', 'Mostly the same as today. **Bold** weeks have some today and lose it here.', '', '| Program | Min | No direct core (days a week) | No direct calves (days a week) |', '|---|---|---|---|');
  for (const slug of Object.keys(VERSIONS)) for (const min of W.LENGTHS) {
    const list = (g) => zero.filter((z) => z[0] === NAMES[slug] && z[1] === min && z[3] === g).map((z) => (z[4] ? '**' + z[2] + '**' : z[2])).join(', ') || 'none';
    if (list('Core') !== 'none' || list('Calves') !== 'none') out.push('| ' + [NAMES[slug], min, list('Core'), list('Calves')].join(' | ') + ' |');
  }
  out.push('', '## What was checked', '',
    '- **Movement patterns:** every week, at every frequency and length, keeps every main pattern it has today.',
    '- **Recovery:** no workout does more total lifting than today, and no muscle gets another hard day. Days and order are unchanged.',
    '- **Progression:** exercises, rep ranges and rest are unchanged, so history and next targets carry on. Fewer sets is not read as a step back.',
    '- **Beginner ramp:** its rules are untouched. A workout is judged against the sets it started with.',
    '- **Approved rules:** Fat Loss is lifting only at 30 and 45 and always has its walk at 60 and 90. Glute Builder walks only at 90. Every 45-minute Muscle Gain week keeps a core exercise.', '',
    '## How long a set takes', '',
    '| Work | Counted as |', '|---|---|', '| Reps | 10 seconds to set up, then 3.5 seconds a rep at the middle of the range |',
    '| "Per leg", "per arm", "per side" | Both sides, a set-up for each, 10 seconds to switch |', '| Walking Lunge and Dead Bug, which alternate | Both sides\' reps, one set-up, no switch |',
    '| "Total, not per side" (Bicycle Crunch, Russian Twist) | Once |', '| Timed holds and carries | The top of the range, for each side when it says so |',
    '| Rest | As programmed, after both sides, not after the last set |', '| Next exercise | 75 seconds |', '| Warm-up | 5, 6, 7 or 8 minutes at 30, 45, 60 or 90 |', '| Optional walk | Counted in the total, shown apart |', '',
    'Where a prescription says nothing, the catalog\'s one-sided flag decides. That applies to Cable Lateral Raise, Triceps Kickback, Single-Arm Cable Row and one Dumbbell Row.', '');
  return out.join('\n');
}

const lit = (v) => "'" + (typeof v === 'string' ? v : JSON.stringify(v)).replace(/'/g, "''") + "'";
const ROWS = Object.keys(VERSIONS).flatMap((slug) => SESSION_KEYS[slug].map((k) => [slug, k, k]).concat(Object.entries(OLD_NAMES[slug]).map(([old, k]) => [slug, old, k])));
function sql(back) {
  const name = 'training_2_gym_length_versions' + (back ? '_recovery' : '');
  const rows = ROWS.map(([slug, stored, k]) => '    (' + [lit(slug), lit(stored), lit(PROGRAMS[slug].sessions[k].plan) + '::jsonb', lit(versionsFor(slug, k)) + '::jsonb'].join(', ') + ')').join(',\n');
  return `-- ${name}  (PENDING, not applied; generated by benchmarks/gym-length-versions.js).
--
${back ? '-- Undoes training_2_gym_length_versions: removes "versions" from the stored plans. Nothing else in them changes.'
    : `-- Adds "versions" to the stored length plans of Muscle Gain, the 90-Day Fat Loss Blueprint and Glute Builder: each
-- workout at 30, 45, 60 and 90 minutes written out so that it truly fits. The rest of each plan is unchanged. The app
-- live today does not read "versions", so this changes nothing until the app update.
-- Every workout, before and after: docs/pre-workout-sheet/gym-lengths.md`}
-- Data only, ${ROWS.length} rows. Started and finished workouts are not touched. Aborts unless every plan is exactly as expected.
-- Run ONLY with the owner's approval, through a tracked migration. Test: benchmarks/test-length-plans.sh
DO $mig$
DECLARE
  r record;
  c int;
  n int := 0;
BEGIN
  FOR r IN SELECT * FROM (VALUES
${rows}
  ) AS v(slug, session_key, original, versions)
  LOOP
    UPDATE public.program_routines pr
       SET length_plan = ${back ? 'r.original' : "r.original || jsonb_build_object('versions', r.versions)"}, updated_at = now()
      FROM public.programs p
     WHERE p.id = pr.program_id AND p.slug = r.slug AND pr.session_key = r.session_key
       AND pr.length_plan = ${back ? "r.original || jsonb_build_object('versions', r.versions)" : 'r.original'};
    GET DIAGNOSTICS c = ROW_COUNT;
    IF c <> 1 THEN RAISE EXCEPTION 'gym length versions: % / % is not in the expected state', r.slug, r.session_key; END IF;
    n := n + c;
  END LOOP;
  IF n <> ${ROWS.length} THEN RAISE EXCEPTION 'gym length versions: expected ${ROWS.length} rows, changed %', n; END IF;
END $mig$;
`;
}
const FILES = {
  [path.join(root, 'supabase/pending/training_2_gym_length_versions.sql')]: sql(false),
  [path.join(root, 'supabase/pending/training_2_gym_length_versions_recovery.sql')]: sql(true),
  [path.join(root, 'docs/pre-workout-sheet/gym-lengths.md')]: report(),
};
if (require.main === module) Object.entries(FILES).forEach(([f, text]) => { fs.writeFileSync(f, text); console.log('wrote ' + path.relative(root, f)); });
module.exports = { VERSIONS, DAYS, SESSION_KEYS, BUILD, each, planFor, seconds, week, setsOf, lifting, overruns, mainLosses, catalog, FILES, ROWS };
