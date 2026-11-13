import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

// Whether the resume editor has edits the server doesn't have yet; accepting a suggestion waits for them.
const resumeEditorSlice = createSlice({
  name: "resumeEditor",
  initialState: { unsaved: false },
  reducers: {
    unsavedResumeChanged: (state, action: PayloadAction<boolean>) => {
      state.unsaved = action.payload;
    },
  },
});

export const { unsavedResumeChanged } = resumeEditorSlice.actions;
export default resumeEditorSlice.reducer;
